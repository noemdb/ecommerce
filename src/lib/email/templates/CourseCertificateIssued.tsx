import {
  Html,
  Heading,
  Text,
  Section,
  Container,
  Body,
  Button,
} from "@react-email/components";

interface CourseCertificateTemplateProps {
  courseTitle: string;
  verificationCode: string;
  portalUrl: string;
}

export function CourseCertificateTemplate({
  courseTitle,
  verificationCode,
  portalUrl,
}: CourseCertificateTemplateProps) {
  return (
    <Html>
      <Body style={main}>
        <Container style={container}>
          <Section>
            <Heading style={h1}>¡Felicidades por completar tu curso!</Heading>
            <Text style={text}>
              Has completado el 100% de <strong>{courseTitle}</strong> y tu
              certificado ya está disponible.
            </Text>
            <Text style={codeBox}>
              Código de verificación: <strong>{verificationCode}</strong>
            </Text>
            <Section style={buttonContainer}>
              <Button style={button} href={portalUrl}>
                Descargar certificado
              </Button>
            </Section>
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

const codeBox = {
  backgroundColor: "#f3f4f6",
  borderRadius: "6px",
  color: "#111827",
  fontSize: "15px",
  padding: "12px 16px",
  margin: "16px 40px",
  textAlign: "center" as const,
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
