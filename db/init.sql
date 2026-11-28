CREATE TABLE clientes (
  id      SERIAL PRIMARY KEY,
  nombre  VARCHAR(100) NOT NULL,
  token   VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE cuentas (
  numero      VARCHAR(20) PRIMARY KEY,
  cliente_id  INTEGER NOT NULL REFERENCES clientes(id),
  saldo       BIGINT  NOT NULL CONSTRAINT chk_saldo_no_negativo CHECK (saldo >= 0)
);

CREATE TABLE transferencias (
  id              UUID PRIMARY KEY,
  cuenta_origen   VARCHAR(20) NOT NULL REFERENCES cuentas(numero),
  cuenta_destino  VARCHAR(20) NOT NULL REFERENCES cuentas(numero),
  monto           BIGINT NOT NULL CONSTRAINT chk_monto_valido CHECK (monto > 0 AND monto <= 1000000),
  idempotency_key VARCHAR(100) UNIQUE,
  creada_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_cuentas_distintas CHECK (cuenta_origen <> cuenta_destino)
);

CREATE INDEX idx_cuentas_cliente_id ON cuentas(cliente_id);
CREATE INDEX idx_transferencias_origen_fecha ON transferencias(cuenta_origen, creada_en DESC);

INSERT INTO clientes (nombre, token) VALUES
  ('Ana',   'token-ana'),
  ('Juan',  'token-juan'),
  ('Sofía', 'token-sofia');

INSERT INTO cuentas (numero, cliente_id, saldo) VALUES
  ('100-001', 1,  500000),
  ('100-002', 1,   50000),
  ('200-001', 2, 1200000),
  ('300-001', 3,       0);
