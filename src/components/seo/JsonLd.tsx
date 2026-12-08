interface JsonLdProps {
  data: Record<string, unknown>;
}

/**
 * Emite un bloque JSON-LD seguro escapando `<` para evitar inyección `</script>`.
 */
export function JsonLd({ data }: JsonLdProps) {
  const safeJson = JSON.stringify(data).replace(/</g, "\\u003c");
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJson }}
    />
  );
}
