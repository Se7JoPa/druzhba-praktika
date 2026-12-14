const auditedTables = ['warehouses', 'categories', 'units', 'products', 'product_files', 'stock_movements'];

exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE products (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      category_id integer NOT NULL REFERENCES categories(id),
      unit_id integer NOT NULL REFERENCES units(id),
      sku varchar(40) NOT NULL,
      name varchar(120) NOT NULL,
      comment text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      deleted_at timestamptz
    );
    CREATE UNIQUE INDEX products_active_sku_key ON products (lower(sku)) WHERE deleted_at IS NULL;

    CREATE TABLE product_files (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      product_id integer NOT NULL REFERENCES products(id),
      name varchar(200) NOT NULL,
      filename varchar(200) NOT NULL,
      data bytea NOT NULL CHECK (octet_length(data) BETWEEN 1 AND 5242880),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      deleted_at timestamptz
    );

    CREATE TABLE stock_movements (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      product_id integer NOT NULL REFERENCES products(id),
      from_warehouse_id integer REFERENCES warehouses(id),
      to_warehouse_id integer REFERENCES warehouses(id),
      kind varchar(16) NOT NULL,
      quantity numeric(14,3) NOT NULL CHECK (quantity > 0),
      occurred_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      deleted_at timestamptz,
      CHECK (
        (kind = 'receipt' AND from_warehouse_id IS NULL AND to_warehouse_id IS NOT NULL)
        OR (kind = 'issue' AND from_warehouse_id IS NOT NULL AND to_warehouse_id IS NULL)
        OR (kind = 'transfer' AND from_warehouse_id IS NOT NULL AND to_warehouse_id IS NOT NULL
            AND from_warehouse_id <> to_warehouse_id)
      )
    );
    CREATE INDEX stock_movements_active_product
      ON stock_movements (product_id, occurred_at, id) WHERE deleted_at IS NULL;

    CREATE VIEW stock_entries AS
      SELECT m.product_id, m.id, m.occurred_at, entry.warehouse_id, entry.delta
      FROM stock_movements m
      CROSS JOIN LATERAL (VALUES (m.from_warehouse_id, -m.quantity), (m.to_warehouse_id, m.quantity))
        AS entry(warehouse_id, delta)
      WHERE m.deleted_at IS NULL AND entry.warehouse_id IS NOT NULL;

    CREATE TABLE change_log (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      user_id integer,
      entity_type varchar(40) NOT NULL,
      entity_id integer NOT NULL,
      operation varchar(12) NOT NULL CHECK (operation IN ('create', 'update', 'archive')),
      changed_fields jsonb NOT NULL,
      occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
    );

    CREATE FUNCTION record_inventory_change() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE
      after_fields jsonb := to_jsonb(NEW) - ARRAY['id','data','created_at','updated_at'];
      before_fields jsonb := '{}'::jsonb;
      differences jsonb;
      action varchar(12) := 'create';
    BEGIN
      IF TG_OP = 'UPDATE' THEN
        action := CASE WHEN OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL
                      THEN 'archive' ELSE 'update' END;
        before_fields := to_jsonb(OLD) - ARRAY['id','data','created_at','updated_at'];
      ELSE
        after_fields := jsonb_strip_nulls(after_fields);
      END IF;

      SELECT coalesce(jsonb_object_agg(field.key,
        jsonb_build_object('before', before_fields -> field.key, 'after', field.value)), '{}'::jsonb)
        INTO differences
        FROM jsonb_each(after_fields) AS field
        WHERE before_fields -> field.key IS DISTINCT FROM field.value;

      IF TG_TABLE_NAME = 'product_files' AND TG_OP = 'UPDATE' THEN
        IF OLD.data IS DISTINCT FROM NEW.data THEN
          differences := differences || '{"file_content":{"before":null,"after":"replaced"}}'::jsonb;
        END IF;
      END IF;

      IF differences <> '{}'::jsonb THEN
        INSERT INTO change_log (entity_type, entity_id, operation, changed_fields)
        VALUES (TG_TABLE_NAME, NEW.id, action, differences);
      END IF;
      RETURN NEW;
    END;
    $$;
  `);
  for (const table of auditedTables) {
    pgm.sql(`CREATE TRIGGER inventory_change AFTER INSERT OR UPDATE ON ${table}
      FOR EACH ROW EXECUTE FUNCTION record_inventory_change()`);
  }
};

exports.down = (pgm) => {
  for (const table of auditedTables) pgm.sql(`DROP TRIGGER inventory_change ON ${table}`);
  pgm.sql(`
    DROP FUNCTION record_inventory_change();
    DROP TABLE change_log;
    DROP VIEW stock_entries;
    DROP TABLE stock_movements;
    DROP TABLE product_files;
    DROP TABLE products;
  `);
};
