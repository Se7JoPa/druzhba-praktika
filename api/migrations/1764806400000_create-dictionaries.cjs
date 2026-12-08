exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE warehouses (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      name varchar(100) NOT NULL,
      code varchar(24) NOT NULL,
      address varchar(200),
      comment varchar(500),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      deleted_at timestamptz
    );

    CREATE UNIQUE INDEX warehouses_active_code_key
      ON warehouses (lower(code)) WHERE deleted_at IS NULL;

    CREATE TABLE categories (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      parent_id integer REFERENCES categories(id),
      name varchar(100) NOT NULL,
      comment varchar(500),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      deleted_at timestamptz,
      CHECK (id <> parent_id)
    );

    CREATE INDEX categories_parent_id_idx ON categories (parent_id);
    CREATE UNIQUE INDEX categories_active_name_key
      ON categories (parent_id, lower(name)) NULLS NOT DISTINCT WHERE deleted_at IS NULL;

    CREATE TABLE units (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      name varchar(100) NOT NULL,
      symbol varchar(16) NOT NULL,
      comment varchar(500),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      deleted_at timestamptz
    );

    CREATE UNIQUE INDEX units_active_symbol_key
      ON units (lower(symbol)) WHERE deleted_at IS NULL;
  `);
};

exports.down = (pgm) => {
  pgm.dropTable('units');
  pgm.dropTable('categories');
  pgm.dropTable('warehouses');
};
