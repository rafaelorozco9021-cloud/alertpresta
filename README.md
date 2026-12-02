# AlertPresta

Sistema web de gestión de préstamos para un único administrador que presta dinero
a personas y necesita controlar cobros, pagos y atrasos.

- **Stack:** Next.js (App Router) + TypeScript, PostgreSQL + Prisma, Tailwind CSS.
- **Moneda:** Sol peruano (PEN), siempre formateado como `S/ 1,500.00`.
- **Zona horaria:** `America/Lima` para todas las comparaciones de fechas.
- **Interfaz:** español, tema negro/carbón con acentos dorados, responsive (móvil primero).

---

## Requisitos

- Node.js 18.17 o superior (recomendado 20+).
- PostgreSQL 14 o superior en ejecución.
- npm.

## 1. Instalar dependencias

```bash
npm install
```

## 2. Configurar variables de entorno

El proyecto incluye un archivo `.env` de desarrollo. Ajusta `DATABASE_URL` a tu
instancia de PostgreSQL. También puedes partir de `.env.example`:

```bash
# Windows (PowerShell)
Copy-Item .env.example .env
```

| Variable       | Descripción                                              |
| -------------- | -------------------------------------------------------- |
| `DATABASE_URL` | Cadena de conexión de PostgreSQL.                        |
| `AUTH_USER`    | Usuario del administrador (por defecto `rene`).          |
| `AUTH_PASS`    | Contraseña del administrador (por defecto `1234`).       |
| `JWT_SECRET`   | Secreto para firmar el JWT. **Cámbialo en producción.**  |

Ejemplo de `DATABASE_URL`:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/alertpresta?schema=public"
```

## 3. Crear la base de datos

Con `psql`:

```sql
CREATE DATABASE alertpresta;
```

O con `createdb`:

```bash
createdb alertpresta
```

## 4. Aplicar migraciones y generar el cliente Prisma

Producción / primera vez con la migración incluida:

```bash
npm run prisma:deploy
```

Desarrollo (crea/aplica migraciones interactivamente):

```bash
npm run prisma:migrate
```

Generar el cliente Prisma manualmente (si hiciera falta):

```bash
npm run prisma:generate
```

## 5. Cargar datos de prueba (seed)

```bash
npm run db:seed
```

El seed crea la configuración por defecto y cuatro clientes:

| Cliente      | Escenario                                                                 |
| ------------ | ------------------------------------------------------------------------- |
| Juan Pérez   | Préstamo semanal: 1 cuota pagada, 3 atrasadas (botones rojos acumulados), 1 que vence hoy y varias futuras. |
| María Gómez  | Préstamo mensual: 1 pago registrado **con atraso**, 1 cuota que vence hoy y 1 futura. |
| Carlos Ramos | Préstamo diario que inicia hoy: todas sus cuotas son futuras (al día).     |
| Ana Torres   | Préstamo pagado por completo (no aparece en deudores).                    |

> El seed **borra** los datos existentes antes de insertar los de prueba.

## 6. Levantar el proyecto

```bash
npm run dev
```

Abre <http://localhost:3000> e inicia sesión con las credenciales configuradas
(por defecto **usuario `rene` / contraseña `1234`**).

---

## Scripts disponibles

| Script                  | Acción                                              |
| ----------------------- | --------------------------------------------------- |
| `npm run dev`           | Servidor de desarrollo.                             |
| `npm run build`         | `prisma generate` + build de producción.            |
| `npm start`             | Servidor de producción (requiere `npm run build`).  |
| `npm run lint`          | ESLint.                                             |
| `npm run typecheck`     | Verificación de tipos TypeScript.                   |
| `npm run prisma:generate` | Genera el cliente Prisma.                         |
| `npm run prisma:migrate`  | `prisma migrate dev`.                             |
| `npm run prisma:deploy`   | `prisma migrate deploy`.                          |
| `npm run db:seed`       | Ejecuta `prisma/seed.ts`.                           |
| `npm run db:studio`     | Abre Prisma Studio.                                 |

---

## Estructura de carpetas

```
prestamos/
├── app/
│   ├── (app)/                 # Zona autenticada (sidebar en escritorio, barra inferior en móvil)
│   │   ├── layout.tsx
│   │   ├── dashboard/
│   │   ├── clientes/
│   │   ├── prestamos/
│   │   ├── deudores/
│   │   └── configuracion/
│   ├── api/                   # Route Handlers (REST)
│   │   ├── auth/login|logout
│   │   ├── settings/
│   │   ├── clients/[id]/
│   │   ├── loans/[id]/
│   │   ├── debtors/[clientId]/
│   │   ├── installments/[id]/pay|undo-pay/
│   │   └── dashboard/
│   ├── login/                 # Pantalla de acceso
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── AppShell.tsx           # Header móvil + barra inferior
│   ├── Sidebar.tsx            # Navegación de escritorio
│   ├── nav.tsx                # Ítems de navegación compartidos
│   └── ui/                    # Modal, ConfirmModal, Progress, Toast
├── lib/
│   ├── auth.ts                # JWT (jose) y cookie
│   ├── client-api.ts          # fetch del cliente
│   ├── date.ts                # fechas y zona America/Lima
│   ├── format.ts              # PEN, fechas, frecuencia, WhatsApp
│   ├── http.ts                # errores JSON
│   ├── loan.ts                # cálculo de cronograma y resumen
│   ├── prisma.ts
│   ├── serialize.ts
│   ├── types.ts
│   └── validators.ts          # esquemas Zod
├── prisma/
│   ├── schema.prisma
│   ├── seed.ts
│   └── migrations/            # migración inicial
├── middleware.ts              # protege rutas y APIs
└── ...
```

---

## Reglas de negocio

### Cálculo del préstamo (interés simple)

```
interés       = capital × (porcentaje / 100)
total a pagar = capital + interés
nº de cuotas  = ceil(total a pagar / monto de cuota)
```

- La **última cuota** se ajusta al saldo restante para que la suma sea exacta.
- La **primera cuota** vence un período después de la fecha de inicio:
  diaria `+1 día`, semanal `+7 días`, mensual `+1 mes` (ajustando al último día
  del mes cuando corresponde).

### Fechas y atrasos

- Las fechas de calendario (`startDate`, `dueDate`) se guardan con `@db.Date`.
- El "hoy" y la detección de atrasos se calculan con
  `Intl.DateTimeFormat` en `America/Lima`, **no** en UTC.
- Una cuota está **atrasada** si está `PENDING` y su vencimiento es anterior a
  hoy en Lima. **No se guarda**: se calcula en tiempo real.
- Un pago se considera "pagado con atraso" si el día de pago (Lima) es posterior
  al día de vencimiento.

### Estados de cuota y de préstamo

- Cuota: `PENDING` o `PAID`.
- Préstamo: `ACTIVE` o `PAID`. Cuando todas las cuotas quedan pagadas, el
  préstamo pasa a `PAID` y el cliente sale de la lista de deudores.

### Cobros en la interfaz

| Situación                         | Botón                                  |
| --------------------------------- | -------------------------------------- |
| Cuota futura                      | Verde **deshabilitado** (fecha + monto) |
| Cuota que vence hoy               | Verde **habilitado**                    |
| Cuota vencida impaga              | Rojo **"Pago atrasado"** (habilitado)   |

Los botones rojos son **acumulativos**: cada cuota atrasada conserva su propio
botón hasta ser pagada. Al pagar una cuota, su botón desaparece y pasa a
"Pagos al día". Se puede **deshacer el último pago** de cada préstamo.

---

## Endpoints REST

| Método | Ruta                                | Descripción                                   |
| ------ | ----------------------------------- | --------------------------------------------- |
| POST   | `/api/auth/login`                   | Valida credenciales y crea cookie httpOnly.   |
| POST   | `/api/auth/logout`                  | Elimina la cookie de sesión.                  |
| GET    | `/api/settings`                     | Obtiene la configuración (la crea si falta).  |
| PUT    | `/api/settings`                     | Actualiza la configuración.                   |
| GET    | `/api/clients?search=`              | Lista/busca clientes.                         |
| POST   | `/api/clients`                      | Crea un cliente.                              |
| GET    | `/api/clients/[id]`                 | Detalle de un cliente.                        |
| PUT    | `/api/clients/[id]`                 | Actualiza (incluye `active`).                 |
| DELETE | `/api/clients/[id]`                 | Elimina si no tiene préstamos (si no, 409).   |
| GET    | `/api/loans`                        | Lista préstamos con resumen y próxima cuota.  |
| POST   | `/api/loans`                        | Crea préstamo + cuotas en una transacción.    |
| GET    | `/api/loans/[id]`                   | Detalle del préstamo con cuotas.              |
| GET    | `/api/debtors?search=&filter=`      | Deudores (`all`, `overdue`, `ontime`).        |
| GET    | `/api/debtors/[clientId]`           | Detalle completo para el modal de cobranza.   |
| POST   | `/api/installments/[id]/pay`        | Registra pago (valida no futura / no pagada). |
| POST   | `/api/installments/[id]/undo-pay`   | Deshace el último pago del préstamo.          |
| GET    | `/api/dashboard`                    | Totales, cobros de hoy y atrasos.             |

Todos los endpoints validan la entrada con **Zod** y devuelven errores en JSON
con códigos HTTP adecuados (`400`, `401`, `404`, `409`, `422`, `500`).

---

## Seguridad

- Un único administrador con credenciales leídas desde `.env` (nunca en el
  frontend).
- JWT firmado con HS256 (`jose`) guardado en cookie `httpOnly`, `sameSite=lax`
  y `secure` automáticamente cuando la petición llega por HTTPS.
- `middleware.ts` protege todas las rutas y endpoints excepto `/login` y
  `/api/auth/login`.
- No se permite eliminar clientes con préstamos; se pueden desactivar.

## Notas

- Cambia `JWT_SECRET` y las credenciales antes de exponer el sistema.
- El formateo de moneda usa `Intl.NumberFormat('es-PE', { style: 'currency',
  currency: 'PEN' })`.
- Para producción ejecuta `npm run build` y `npm start`.
