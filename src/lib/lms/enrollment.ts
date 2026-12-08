import { prisma } from "@/lib/prisma";
import { NotFoundError } from "@/lib/errors";

export interface AutoEnrollResult {
  customerEmail: string;
  customerName: string;
  enrolledCourses: Array<{ courseId: string; title: string; slug: string }>;
}

/**
 * Crea matrículas para todos los items SERVICE de una orden.
 * Idempotente — no sobreescribe matrículas existentes (ADR-003).
 * Devuelve únicamente los cursos recién matriculados para evitar emails duplicados.
 */
export async function autoEnrollCustomerToCourses(
  orderId: string,
): Promise<AutoEnrollResult> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: {
        include: {
          product: {
            select: {
              type: true,
              courseId: true,
              course: { select: { id: true, title: true, slug: true } },
            },
          },
        },
      },
    },
  });

  if (!order) throw new NotFoundError("Orden no encontrada");

  const enrolledCourses: AutoEnrollResult["enrolledCourses"] = [];
  if (!order.customerId) {
    return {
      customerEmail: order.customerEmail,
      customerName: order.customerName,
      enrolledCourses,
    };
  }

  for (const item of order.items) {
    if (item.product.type !== "SERVICE") continue;
    if (!item.product.courseId || !item.product.course) continue;

    const existing = await prisma.courseEnrollment.findUnique({
      where: {
        customerId_courseId: {
          customerId: order.customerId,
          courseId: item.product.courseId,
        },
      },
      select: { id: true },
    });

    if (existing) continue;

    await prisma.courseEnrollment.upsert({
      where: {
        customerId_courseId: {
          customerId: order.customerId,
          courseId: item.product.courseId,
        },
      },
      create: {
        customerId: order.customerId,
        courseId: item.product.courseId,
        orderId: order.id,
      },
      update: {}, // No sobreescribir — ver ADR-003
    });

    enrolledCourses.push({
      courseId: item.product.course.id,
      title: item.product.course.title,
      slug: item.product.course.slug,
    });
  }

  return {
    customerEmail: order.customerEmail,
    customerName: order.customerName,
    enrolledCourses,
  };
}

/**
 * Recalcula CourseEnrollment.progress desde LessonProgress.
 * Invocar tras add/remove lecciones y tras markLessonComplete.
 */
export async function recalculateCourseProgress(
  customerId: string,
  courseId: string,
): Promise<number> {
  const [totalLessons, completedLessons] = await Promise.all([
    prisma.courseLesson.count({
      where: {
        isPublished: true,
        module: { courseId, isPublished: true },
      },
    }),
    prisma.lessonProgress.count({
      where: {
        customerId,
        completed: true,
        lesson: {
          isPublished: true,
          module: { courseId, isPublished: true },
        },
      },
    }),
  ]);

  const progress =
    totalLessons === 0
      ? 0
      : Math.round((completedLessons / totalLessons) * 100);

  await prisma.courseEnrollment.update({
    where: { customerId_courseId: { customerId, courseId } },
    data: { progress, completedAt: progress === 100 ? new Date() : null },
  });

  return progress;
}
