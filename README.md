# Transferencias bancarias — NestJS + React + PostgreSQL

API de consulta de cuentas y transferencias entre cuentas, con un frontend mínimo para operarla.

## 1. Cómo levantar la solución y correr los tests

Requisitos: Docker (con Compose) y Node.js 20+.

```bash
# Base de datos (PostgreSQL 17)
docker compose up -d
docker compose down -v && docker compose up -d   # reinicia los datos de prueba

# Backend (puerto 3000)
cd backend && npm install && npm run start:dev

# Frontend (puerto 5173, apunta a http://localhost:3000 o a VITE_API_URL)
cd frontend && npm install && npm run dev

# Tests del backend (Jest, no necesitan base de datos)
cd backend && npm test
```

El backend toma por defecto los valores de `docker-compose.yml`; se pueden sobrescribir con `PORT`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` y `DB_NAME`.
Datos de prueba (`db/init.sql`): `token-ana` (`100-001`, `100-002`), `token-juan` (`200-001`), `token-sofia` (`300-001`, saldo 0).

## 2. Cómo organicé las capas del backend

Arquitectura hexagonal en `backend/src/app/`. Las dependencias apuntan siempre hacia el dominio.

- **`domain/`**: entidades (`Cuenta`, `Transferencia`, `Cliente`) con las reglas de negocio, jerarquía `DomainError` y puertos. Sin `@nestjs/*` ni `pg`.
- **`application/`**: casos de uso (`ObtenerCuentasService`, `RealizarTransferenciaService`) en TypeScript puro. Se testean con puertos falsos.
- **`infrastructure/`**: adaptadores PostgreSQL, controladores, `BearerTokenGuard` y `GlobalDomainExceptionFilter` (errores como `{ codigo, mensaje }`). `AppModule` cablea todo con `useFactory` y tokens de inyección.

Frontend (`frontend/src/`): `services/` (cliente HTTP sin React), `hooks/` (estado e idempotencia) y `components/` (presentación).

## 3. Qué cambié del modelo de datos y de la API, y por qué

Todo es aditivo; el contrato de `GET /cuentas` y `POST /transferencias` no cambia.

- `CHECK (saldo >= 0)` en `cuentas`, y `CHECK (monto > 0 AND monto <= 1000000)` y `CHECK (cuenta_origen <> cuenta_destino)` en `transferencias`: la base protege las invariantes aunque falle una validación de la aplicación.
- `idempotency_key VARCHAR(100) UNIQUE` en `transferencias` y header opcional `Idempotency-Key` en `POST /transferencias`: permite reintentos sin duplicar. Es opcional para no romper clientes del contrato original.
- Índices por `cliente_id` y por `(cuenta_origen, creada_en)`: consulta de cuentas y auditoría.

Errores, siempre con formato `{ codigo, mensaje }`:

| HTTP | `codigo` | Cuándo |
|---|---|---|
| 400 | `MONTO_INVALIDO` | Monto no numérico, no entero, `<= 0` o `> 1.000.000` |
| 400 | `CUENTA_INVALIDA` / `CUENTAS_IGUALES` | Cuenta ausente o no string / origen igual a destino |
| 400 | `IDEMPOTENCY_KEY_INVALIDA` | Clave de más de 100 caracteres |
| 401 | `NO_AUTORIZADO` | Token ausente o inválido |
| 403 | `CUENTA_ORIGEN_NO_AUTORIZADA` | Origen inexistente o ajeno; clave de idempotencia de otro cliente |
| 404 | `CUENTA_DESTINO_NO_EXISTE` | Destino inexistente |
| 409 | `CONFLICTO_IDEMPOTENCIA` | Misma clave con otro origen, destino o monto |
| 422 | `SALDO_INSUFICIENTE` | Saldo menor al monto |

## 4. Cómo resolví los reintentos, la concurrencia y el acceso a cuentas ajenas

**Concurrencia**
- Cada transferencia corre en una transacción: débito, crédito y registro se confirman juntos o no se aplica nada. Si falla el `ROLLBACK`, la conexión se descarta del pool (`client.release(err)`).
- Bloqueo pesimista: `SELECT ... WHERE numero IN ($1, $2) ORDER BY numero ASC FOR UPDATE`. El orden ascendente hace que dos transferencias cruzadas (A→B y B→A) tomen los locks en el mismo orden y no haya deadlock.
- El saldo se lee ya bloqueado, y `CHECK (saldo >= 0)` queda como última barrera.
- Los `BIGINT` llegan como string desde `pg`; `parseSafeBigInt` los convierte y valida con `Number.isSafeInteger`.

**Reintentos**
- El frontend genera un `Idempotency-Key` (UUID v4) por intención de transferencia. Ante un error de red o una respuesta incierta reenvía la misma clave; la rota tras un éxito, un error de negocio o un cambio en los datos.
- El backend busca la clave dentro de la transacción y captura `23505` para el caso de requests simultáneos con la misma clave. Si coincide titular y payload, devuelve la transferencia original sin volver a mover dinero; si el payload cambió, responde `409`.

**Acceso a cuentas ajenas**
- `BearerTokenGuard` resuelve el cliente desde `Authorization: Bearer <token>` (`401` si falta o es inválido).
- La titularidad de la cuenta origen se valida sobre la fila bloqueada (`Cuenta.asegurarTitularidad`), y también en el replay de idempotencia, para que nadie reutilice o sondee claves ajenas. En ambos casos: `403 CUENTA_ORIGEN_NO_AUTORIZADA`.

## 5. Supuestos y qué haría con más tiempo

**Supuestos**
- Una sola moneda (CLP, sin decimales), por eso los montos son enteros.
- Origen inexistente y origen ajeno devuelven el mismo `403`, para no revelar qué cuentas existen.
- Los tokens de `clientes.token` están en texto plano por simplicidad del ejercicio.

**Con más tiempo**
- Ledger de doble entrada inmutable, con conciliación contra el saldo materializado.
- TTL y limpieza periódica de las claves de idempotencia.
- Tests E2E con Testcontainers que disparen ráfagas concurrentes en CI.
- JWT/OAuth2 en lugar de tokens estáticos, logs estructurados con `correlationId`, métricas y rate limiting por cliente.
