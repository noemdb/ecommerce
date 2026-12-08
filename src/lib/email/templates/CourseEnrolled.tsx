import {
  Html,
  Heading,
  Text,
  Section,
  Container,
  Body,
  Button,
} from "@react-email/components";

interface CourseEnrolledTemplateProps {
  customerName: string;
  courseTitle: string;
  courseUrl: string;
}

export function CourseEnrolledTemplate({
  customerName,
  courseTitle,
  courseUrl,
}: CourseEnrolledTemplateProps) {
  return (
    <Html>
      <Body style={main}>
        <Container style={container}>
          <Section>
            <Heading style={h1}>¡Bienvenido a {courseTitle}!</Heading>
            <Text style={text}>Hola {customerName},</Text>
            <Text style={text}>
              Tu matrícula en <strong>{courseTitle}</strong> ya está activa.
              Puedes acceder a todas las lecciones y recursos desde tu portal de
              estudiante.
            </Text>
            <Section style={buttonContainer}>
              <Button style={button} href={courseUrl}>
                Ir a mi curso
              </Button>
            </Section>
            <Text style={mutedText}>
              Si compraste como invitado, puedes iniciar sesión con tu correo o
              usando WhatsApp OTP desde la página de acceso.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const main = {
  backgroundColor: "#f6f9fc",
  fontFamily:
    '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Ubuntu,sans-serif',
};

const container = {
  backgroundColor: "#ffffff",
  margin: "0 auto",
  padding: "20px 0 48px",
  marginBottom: "64px",
};

const h1 = {
  color: "#111827",
  fontSize: "24px",
  fontWeight: "bold",
  textAlign: "center" as const,
  margin: "30px 24px",
};

const text = {
  color: "#333",
  fontSize: "16px",
  lineHeight: "26px",
  textAlign: "left" as const,
  margin: "10px 40px",
};

const mutedText = {
  color: "#6b7280",
  fontSize: "13px",
  lineHeight: "20px",
  textAlign: "left" as const,
  margin: "20px 40px 0",
};

const buttonContainer = {
  textAlign: "center" as const,
  margin: "24px 0",
};

const button = {
  backgroundColor: "#111827",
  borderRadius: "6px",
  color: "#ffffff",
  fontSize: "15px",
  fontWeight: "bold",
  textDecoration: "none",
  padding: "12px 24px",
};
