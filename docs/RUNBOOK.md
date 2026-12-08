# RUNBOOK.md — Operación y Despliegue (Ecommerce Premium)

Guía operativa para despliegues, migraciones, respaldos y respuesta ante incidentes.

---

## 1. Despliegue controlado en Vercel
`vercel.json` desactiva despliegues automáticos en `main` y `develop` (`deploymentEnabled: false`).

### Checklist pre-deploy
1. Ejecutar localmente `npm run check` (`tsc --noEmit` + `vitest run`) y verificar CI en verde (`.github/workflows/ci.yml`).
2. Confirmar que todas las variables requeridas en `.env.example` existan en Vercel Production:
   - `DATABASE_URL`, `DIRECT_URL`
   - `AUTH_SECRET` (mín. 32 caracteres)
   - `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_ADMIN`
   - `UPLOADTHING_TOKEN`
   - `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
   - `NEXT_PUBLIC_APP_URL`
   - Si WhatsApp está activo: `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`
3. Lanzar despliegue manual (`vercel --prod` o desde el dashboard de Vercel).
4. Verificar `GET https://<dominio>/api/health` → debe responder `200 { "status": "ok", "database": "connected" }`.
5. Verificar cabeceras de seguridad (`curl -I https://<dominio>`).

---

## 2. Migraciones seguras en Neon PostgreSQL
`npm run build` corre `npx prisma migrate deploy` automáticamente durante el build de producción.

1. **Antes de migraciones destructivas** (drop column/table o cambios de tipo):
   - Crear un **branch/snapshot en Neon** desde producción.
   - Exportar un respaldo JSON desde `/admin/backup` (`exportDatabase`).
2. Probar la migración primero en un branch de staging en Neon con `npx prisma migrate deploy`.
3. En caso de fallo, restaurar apuntando al punto de recuperación (*Point-in-Time Restore*) de Neon y revertir el despliegue en Vercel.

---

## 3. Respaldos y Datasets Temáticos (`prisma/customSeed/`)
- **Respaldo completo:** `/admin/backup` (solo `ADMIN`) permite exportar e importar el estado JSON completo (`src/actions/database-manager.ts`).
- **Datasets de demostración/verticales:** `prisma/customSeed/` incluye seeds prearmados para `default`, `biologia`, `papercraffting` y `reposteria`.

---

## 4. Playbook de Incidentes Comunes

### A. Error `AUTH_SECRET is required` al arrancar
- **Causa:** Falta `AUTH_SECRET` o mide menos de 32 caracteres (`src/auth.ts`).
- **Acción:** Generar nuevo secreto con `openssl rand -base64 32`, configurarlo en Vercel y redesplegar. *(Nota: invalida sesiones JWT previas; los usuarios deberán volver a iniciar sesión.)*

### B. Fallos en envío de correos (Resend)
- **Síntoma:** Órdenes o matrículas LMS se completan en DB pero el cliente no recibe correo (los envíos son no-bloqueantes).
- **Acción:** Revisar logs de Vercel (`[CHECKOUT_ACTION]`, `[updateOrderStatus]`), verificar cuota/dominio verificado en Resend y que `EMAIL_FROM` coincida con el dominio verificado.

### C. Webhook de WhatsApp responde `401 Unauthorized`
- **Causa:** `WHATSAPP_APP_SECRET` no coincide con el App Secret de Meta for Developers o falta en producción.
- **Acción:** Copiar el App Secret exacto desde Meta App Dashboard → Configuración básica → actualizar `WHATSAPP_APP_SECRET` en Vercel.

### D. `GET /api/health` responde `503`
- **Causa:** Neon suspendido, credenciales expiradas o límite de conexiones alcanzado.
- **Acción:** Verificar estado del proyecto en Neon Console, validar `DATABASE_URL` (pooled) y revisar logs de `HEALTHCHECK_DB_FAILURE`.

### E. Bloqueo inmediato de una cuenta comprometida
- **Acción:** Desactivar el `User` en `/admin/usuarios` o purgar/bloquear el `Customer` en `/admin/clientes`. `revokeUserSession()` invalida su JWT al instante vía Redis (o en ≤ 5 min por revalidación en DB según `ADR-013`).
