import { Resend } from "resend";
import { env } from "@/lib/env";
import { CourseEnrolledTemplate } from "@/lib/email/templates/CourseEnrolled";
import { CourseCertificateTemplate } from "@/lib/email/templates/CourseCertificateIssued";

const resend = new Resend(env.RESEND_API_KEY);

export async function sendEnrollmentEmail(
  email: string,
  courseTitle: string,
  options?: { customerName?: string; courseSlug?: string }
): Promise<void> {
  const courseUrl = options?.courseSlug
    ? `${env.NEXT_PUBLIC_APP_URL}/cuenta/cursos/${options.courseSlug}`
    : `${env.NEXT_PUBLIC_APP_URL}/cuenta/cursos`;

  const { error } = await resend.emails.send({
    from: env.EMAIL_FROM,
    to: [email],
    subject: `Bienvenido al curso: ${courseTitle}`,
    react: CourseEnrolledTemplate({
      customerName: options?.customerName || "Estudiante",
      courseTitle,
      courseUrl,
    }),
  });

  if (error) {
    const msg =
      typeof error === "object" && error !== null
        ? String((error as { message?: unknown }).message ?? "") ||
          JSON.stringify(error)
        : String(error);
    throw new Error(msg || "Resend error sending enrollment email");
  }
}

export async function sendCertificateEmail(
  email: string,
  courseTitle: string,
  verificationCode: string
): Promise<void> {
  const portalUrl = `${env.NEXT_PUBLIC_APP_URL}/cuenta/cursos`;

  const { error } = await resend.emails.send({
    from: env.EMAIL_FROM,
    to: [email],
    subject: `¡Felicidades! Tu certificado de ${courseTitle}`,
    react: CourseCertificateTemplate({
      courseTitle,
      verificationCode,
      portalUrl,
    }),
  });

  if (error) {
    const msg =
      typeof error === "object" && error !== null
        ? String((error as { message?: unknown }).message ?? "") ||
          JSON.stringify(error)
        : String(error);
    throw new Error(msg || "Resend error sending certificate email");
  }
}
