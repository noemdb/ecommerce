import { describe, it, expect, vi, beforeEach } from "vitest";
import { UnauthorizedError, NotFoundError } from "@/lib/errors";

const prismaMock = {
  courseEnrollment: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
    update: vi.fn(),
  },
  courseLesson: {
    count: vi.fn(),
  },
  lessonProgress: {
    count: vi.fn(),
  },
  lessonResource: {
    findUnique: vi.fn(),
  },
  order: {
    findUnique: vi.fn(),
  },
};

const generateSignedURLMock = vi.fn();

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/uploadthing", () => ({
  utapi: {
    generateSignedURL: (...args: unknown[]) => generateSignedURLMock(...args),
    deleteFiles: vi.fn(),
  },
}));

describe("LMS access guard, resource signed URLs, and enrollment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requireCourseEnrollment throws UnauthorizedError when not enrolled", async () => {
    prismaMock.courseEnrollment.findUnique.mockResolvedValueOnce(null);
    const { requireCourseEnrollment } = await import("@/lib/lms/access-guard");

    await expect(
      requireCourseEnrollment("cust_1", "course_1")
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("getProtectedResourceUrl throws NotFoundError when resource does not exist", async () => {
    prismaMock.lessonResource.findUnique.mockResolvedValueOnce(null);
    const { getProtectedResourceUrl } = await import(
      "@/lib/lms/resource-access"
    );

    await expect(
      getProtectedResourceUrl("res_missing", "cust_1")
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("getProtectedResourceUrl rejects non-enrolled customer and returns 300s signed URL for enrolled", async () => {
    const { getProtectedResourceUrl } = await import(
      "@/lib/lms/resource-access"
    );

    prismaMock.lessonResource.findUnique.mockResolvedValueOnce({
      id: "res_1",
      fileKey: "private_key_123",
      fileType: "PDF",
      mimeType: "application/pdf",
      title: "Guía PDF",
      lesson: { module: { course: { enrollments: [] } } },
    });

    await expect(
      getProtectedResourceUrl("res_1", "cust_1")
    ).rejects.toBeInstanceOf(UnauthorizedError);

    prismaMock.lessonResource.findUnique.mockResolvedValueOnce({
      id: "res_1",
      fileKey: "private_key_123",
      fileType: "PDF",
      mimeType: "application/pdf",
      title: "Guía PDF",
      lesson: { module: { course: { enrollments: [{ id: "enr_1" }] } } },
    });
    generateSignedURLMock.mockResolvedValueOnce({
      ufsUrl: "https://utfs.io/signed/private_key_123?token=abc",
    });

    const res = await getProtectedResourceUrl("res_1", "cust_1");
    expect(generateSignedURLMock).toHaveBeenCalledWith("private_key_123", {
      expiresIn: 300,
    });
    expect(res.signedUrl).toContain("private_key_123");
    expect(res.fileType).toBe("PDF");
  });

  it("autoEnrollCustomerToCourses enrolls only new SERVICE courses and skips existing ones", async () => {
    prismaMock.order.findUnique.mockResolvedValueOnce({
      id: "ord_1",
      customerId: "cust_1",
      customerEmail: "ana@example.com",
      customerName: "Ana",
      items: [
        {
          product: {
            type: "SERVICE",
            courseId: "course_existing",
            course: { id: "course_existing", title: "Curso 1", slug: "curso-1" },
          },
        },
        {
          product: {
            type: "SERVICE",
            courseId: "course_new",
            course: { id: "course_new", title: "Curso 2", slug: "curso-2" },
          },
        },
        {
          product: { type: "PRODUCT", courseId: null, course: null },
        },
      ],
    });
    prismaMock.courseEnrollment.findUnique
      .mockResolvedValueOnce({ id: "enr_old" })
      .mockResolvedValueOnce(null);

    const { autoEnrollCustomerToCourses } = await import("@/lib/lms/enrollment");
    const result = await autoEnrollCustomerToCourses("ord_1");

    expect(prismaMock.courseEnrollment.upsert).toHaveBeenCalledTimes(1);
    expect(result.enrolledCourses).toEqual([
      { courseId: "course_new", title: "Curso 2", slug: "curso-2" },
    ]);
  });

  it("recalculateCourseProgress sets completedAt only when progress reaches 100%", async () => {
    const { recalculateCourseProgress } = await import("@/lib/lms/enrollment");

    prismaMock.courseLesson.count.mockResolvedValueOnce(4);
    prismaMock.lessonProgress.count.mockResolvedValueOnce(2);
    const p50 = await recalculateCourseProgress("cust_1", "course_1");
    expect(p50).toBe(50);
    expect(prismaMock.courseEnrollment.update).toHaveBeenLastCalledWith({
      where: { customerId_courseId: { customerId: "cust_1", courseId: "course_1" } },
      data: { progress: 50, completedAt: null },
    });

    prismaMock.courseLesson.count.mockResolvedValueOnce(4);
    prismaMock.lessonProgress.count.mockResolvedValueOnce(4);
    const p100 = await recalculateCourseProgress("cust_1", "course_1");
    expect(p100).toBe(100);
    expect(prismaMock.courseEnrollment.update).toHaveBeenLastCalledWith({
      where: { customerId_courseId: { customerId: "cust_1", courseId: "course_1" } },
      data: { progress: 100, completedAt: expect.any(Date) },
    });
  });
});
