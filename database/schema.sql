CREATE SCHEMA IF NOT EXISTS dbo;

CREATE TABLE IF NOT EXISTS dbo.warehouses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code varchar(30) NOT NULL UNIQUE,
    name varchar(150) NOT NULL,
    address varchar(300),
    isactive boolean NOT NULL DEFAULT true,
    createdat timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dbo.categories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code varchar(30) NOT NULL UNIQUE,
    name varchar(120) NOT NULL,
    parentid uuid REFERENCES dbo.categories(id),
    isactive boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS dbo.suppliers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code varchar(30) NOT NULL UNIQUE,
    name varchar(200) NOT NULL,
    taxcode varchar(30),
    contactname varchar(120),
    phone varchar(30),
    email varchar(254),
    address varchar(300),
    isactive boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS dbo.customers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code varchar(30) NOT NULL UNIQUE,
    name varchar(200) NOT NULL,
    taxcode varchar(30),
    contactname varchar(120),
    phone varchar(30),
    email varchar(254),
    address varchar(300),
    isactive boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS dbo.products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sku varchar(50) NOT NULL UNIQUE,
    name varchar(200) NOT NULL,
    imagekey varchar(50),
    categoryid uuid REFERENCES dbo.categories(id),
    unit varchar(30) NOT NULL,
    unitcost numeric(18, 2) NOT NULL DEFAULT 0 CHECK (unitcost >= 0),
    minimumstock numeric(18, 3) NOT NULL DEFAULT 0 CHECK (minimumstock >= 0),
    isactive boolean NOT NULL DEFAULT true,
    createdat timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dbo.users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email varchar(254) NOT NULL UNIQUE,
    displayname varchar(150) NOT NULL,
    passwordhash varchar(100) NOT NULL,
    role varchar(30) NOT NULL CHECK (role IN ('Admin', 'WarehouseManager', 'WarehouseStaff', 'Accountant', 'Viewer')),
    warehouseid uuid REFERENCES dbo.warehouses(id),
    isactive boolean NOT NULL DEFAULT true,
    lastloginat timestamptz,
    tokenversion integer NOT NULL DEFAULT 0 CHECK (tokenversion >= 0),
    createdat timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (
        (role IN ('WarehouseManager', 'WarehouseStaff') AND warehouseid IS NOT NULL) OR
        (role IN ('Admin', 'Accountant', 'Viewer') AND warehouseid IS NULL)
    )
);

CREATE TABLE IF NOT EXISTS dbo.passwordresettokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    userid uuid NOT NULL REFERENCES dbo.users(id),
    tokenhash bytea NOT NULL UNIQUE CHECK (octet_length(tokenhash) = 32),
    createdat timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expiresat timestamptz NOT NULL,
    usedat timestamptz,
    CHECK (expiresat > createdat)
);

CREATE INDEX IF NOT EXISTS ix_passwordresettokens_user_used_expires
    ON dbo.passwordresettokens(userid, usedat, expiresat);

CREATE TABLE IF NOT EXISTS dbo.inventory (
    warehouseid uuid NOT NULL REFERENCES dbo.warehouses(id),
    productid uuid NOT NULL REFERENCES dbo.products(id),
    quantity numeric(18, 3) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    updatedat timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (warehouseid, productid)
);

CREATE TABLE IF NOT EXISTS dbo.documents (
    id uuid PRIMARY KEY,
    documentnumber varchar(30) NOT NULL UNIQUE,
    type varchar(20) NOT NULL CHECK (type IN ('Inbound', 'Outbound', 'Transfer', 'Stocktake')),
    status varchar(20) NOT NULL CHECK (status IN ('Draft', 'PendingApproval', 'Approved', 'Rejected', 'Cancelled')),
    sourcewarehouseid uuid REFERENCES dbo.warehouses(id),
    destinationwarehouseid uuid REFERENCES dbo.warehouses(id),
    supplierid uuid REFERENCES dbo.suppliers(id),
    customerid uuid REFERENCES dbo.customers(id),
    reason varchar(500) NOT NULL,
    notes varchar(1000),
    createdby uuid NOT NULL REFERENCES dbo.users(id),
    createdat timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewedby uuid REFERENCES dbo.users(id),
    reviewedat timestamptz,
    reviewreason varchar(500),
    CHECK (
        (type = 'Inbound' AND destinationwarehouseid IS NOT NULL AND sourcewarehouseid IS NULL) OR
        (type = 'Outbound' AND sourcewarehouseid IS NOT NULL AND destinationwarehouseid IS NULL) OR
        (type = 'Transfer' AND sourcewarehouseid IS NOT NULL AND destinationwarehouseid IS NOT NULL AND sourcewarehouseid <> destinationwarehouseid) OR
        (type = 'Stocktake' AND sourcewarehouseid IS NOT NULL AND destinationwarehouseid IS NULL)
    ),
    CHECK (
        (status IN ('Approved', 'Rejected') AND reviewedby IS NOT NULL AND reviewedat IS NOT NULL AND reviewreason IS NOT NULL) OR
        (status NOT IN ('Approved', 'Rejected') AND reviewedby IS NULL AND reviewedat IS NULL AND reviewreason IS NULL)
    )
);

CREATE TABLE IF NOT EXISTS dbo.documentlines (
    id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    documentid uuid NOT NULL REFERENCES dbo.documents(id),
    productid uuid NOT NULL REFERENCES dbo.products(id),
    quantity numeric(18, 3) NOT NULL CHECK (quantity >= 0),
    unitcost numeric(18, 2) CHECK (unitcost IS NULL OR unitcost >= 0),
    UNIQUE (documentid, productid)
);

CREATE TABLE IF NOT EXISTS dbo.stockmovements (
    id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    documentid uuid NOT NULL REFERENCES dbo.documents(id),
    warehouseid uuid NOT NULL REFERENCES dbo.warehouses(id),
    productid uuid NOT NULL REFERENCES dbo.products(id),
    quantitydelta numeric(18, 3) NOT NULL CHECK (quantitydelta <> 0),
    quantityafter numeric(18, 3) NOT NULL CHECK (quantityafter >= 0),
    createdby uuid NOT NULL REFERENCES dbo.users(id),
    createdat timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dbo.activitylogs (
    id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    userid uuid NOT NULL REFERENCES dbo.users(id),
    action varchar(60) NOT NULL,
    entitytype varchar(40) NOT NULL,
    entityid uuid,
    details varchar(1000),
    createdat timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dbo.documentcounters (
    documenttype varchar(20) NOT NULL,
    counterdate date NOT NULL,
    lastvalue integer NOT NULL CHECK (lastvalue > 0),
    PRIMARY KEY (documenttype, counterdate)
);

CREATE INDEX IF NOT EXISTS ix_inventory_product ON dbo.inventory(productid, warehouseid) INCLUDE (quantity);
CREATE INDEX IF NOT EXISTS ix_products_name ON dbo.products(name) INCLUDE (sku, categoryid, unit, unitcost, minimumstock) WHERE isactive = true;
CREATE INDEX IF NOT EXISTS ix_documents_status_createdat ON dbo.documents(status, createdat DESC) INCLUDE (type, sourcewarehouseid, destinationwarehouseid);
CREATE INDEX IF NOT EXISTS ix_documents_warehouse_createdat ON dbo.documents(sourcewarehouseid, createdat DESC);
CREATE INDEX IF NOT EXISTS ix_stockmovements_product_createdat ON dbo.stockmovements(productid, createdat DESC) INCLUDE (warehouseid, quantitydelta, quantityafter);
CREATE INDEX IF NOT EXISTS ix_activitylogs_createdat ON dbo.activitylogs(createdat DESC) INCLUDE (userid, action, entitytype, entityid);

CREATE OR REPLACE FUNCTION dbo.protect_final_document()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.status IN ('Approved', 'Rejected', 'Cancelled')
       OR NOT (
           (OLD.status = 'Draft' AND NEW.status IN ('Draft', 'PendingApproval', 'Cancelled')) OR
           (OLD.status = 'PendingApproval' AND NEW.status IN ('PendingApproval', 'Approved', 'Rejected', 'Cancelled'))
       ) THEN
        RAISE EXCEPTION 'Finalized documents cannot be edited.' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_documents_protect_final ON dbo.documents;
CREATE TRIGGER tr_documents_protect_final
BEFORE UPDATE ON dbo.documents
FOR EACH ROW EXECUTE FUNCTION dbo.protect_final_document();

CREATE OR REPLACE FUNCTION dbo.validate_document_line()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    target_document_id uuid;
    target_status varchar(20);
    target_type varchar(20);
BEGIN
    target_document_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.documentid ELSE NEW.documentid END;
    SELECT status, type INTO target_status, target_type
    FROM dbo.documents WHERE id = target_document_id FOR UPDATE;
    IF target_status IN ('Approved', 'Rejected', 'Cancelled') THEN
        RAISE EXCEPTION 'Lines on finalized documents cannot be edited.' USING ERRCODE = '23514';
    END IF;
    IF TG_OP <> 'DELETE' AND target_type <> 'Stocktake' AND NEW.quantity <= 0 THEN
        RAISE EXCEPTION 'Non-stocktake document quantities must be positive.' USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_documentlines_validate_and_protect ON dbo.documentlines;
CREATE TRIGGER tr_documentlines_validate_and_protect
BEFORE INSERT OR UPDATE OR DELETE ON dbo.documentlines
FOR EACH ROW EXECUTE FUNCTION dbo.validate_document_line();

CREATE OR REPLACE FUNCTION dbo.apply_inventory_delta(
    target_document_id uuid,
    target_warehouse_id uuid,
    target_product_id uuid,
    delta numeric(18, 3),
    actor_id uuid
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    current_quantity numeric(18, 3);
    next_quantity numeric(18, 3);
BEGIN
    IF delta = 0 THEN
        RETURN;
    END IF;
    INSERT INTO dbo.inventory (warehouseid, productid, quantity)
    VALUES (target_warehouse_id, target_product_id, 0)
    ON CONFLICT (warehouseid, productid) DO NOTHING;
    SELECT quantity INTO current_quantity
    FROM dbo.inventory
    WHERE warehouseid = target_warehouse_id AND productid = target_product_id
    FOR UPDATE;
    next_quantity := current_quantity + delta;
    IF next_quantity < 0 THEN
        RAISE EXCEPTION 'Insufficient inventory for this document.' USING ERRCODE = '23514';
    END IF;
    UPDATE dbo.inventory
    SET quantity = next_quantity, updatedat = CURRENT_TIMESTAMP
    WHERE warehouseid = target_warehouse_id AND productid = target_product_id;
    INSERT INTO dbo.stockmovements (
        documentid, warehouseid, productid, quantitydelta, quantityafter, createdby
    ) VALUES (
        target_document_id, target_warehouse_id, target_product_id, delta, next_quantity, actor_id
    );
END;
$$;

CREATE OR REPLACE FUNCTION dbo.post_approved_document()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    line record;
    current_quantity numeric(18, 3);
BEGIN
    IF OLD.status = 'Approved' OR NEW.status <> 'Approved' THEN
        RETURN NEW;
    END IF;
    FOR line IN
        SELECT productid, quantity FROM dbo.documentlines WHERE documentid = NEW.id
    LOOP
        IF NEW.type = 'Inbound' THEN
            PERFORM dbo.apply_inventory_delta(NEW.id, NEW.destinationwarehouseid, line.productid, line.quantity, NEW.reviewedby);
        ELSIF NEW.type IN ('Outbound', 'Transfer') THEN
            PERFORM dbo.apply_inventory_delta(NEW.id, NEW.sourcewarehouseid, line.productid, -line.quantity, NEW.reviewedby);
            IF NEW.type = 'Transfer' THEN
                PERFORM dbo.apply_inventory_delta(NEW.id, NEW.destinationwarehouseid, line.productid, line.quantity, NEW.reviewedby);
            END IF;
        ELSIF NEW.type = 'Stocktake' THEN
            INSERT INTO dbo.inventory (warehouseid, productid, quantity)
            VALUES (NEW.sourcewarehouseid, line.productid, 0)
            ON CONFLICT (warehouseid, productid) DO NOTHING;
            SELECT quantity INTO current_quantity
            FROM dbo.inventory
            WHERE warehouseid = NEW.sourcewarehouseid AND productid = line.productid
            FOR UPDATE;
            PERFORM dbo.apply_inventory_delta(
                NEW.id, NEW.sourcewarehouseid, line.productid,
                line.quantity - current_quantity, NEW.reviewedby
            );
        END IF;
    END LOOP;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_documents_apply_inventory ON dbo.documents;
CREATE TRIGGER tr_documents_apply_inventory
AFTER UPDATE OF status ON dbo.documents
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'Approved')
EXECUTE FUNCTION dbo.post_approved_document();

CREATE OR REPLACE FUNCTION dbo.prevent_immutable_record_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Audit and stock movement records are immutable.' USING ERRCODE = '23514';
END;
$$;

DROP TRIGGER IF EXISTS tr_stockmovements_immutable ON dbo.stockmovements;
CREATE TRIGGER tr_stockmovements_immutable
BEFORE UPDATE OR DELETE ON dbo.stockmovements
FOR EACH ROW EXECUTE FUNCTION dbo.prevent_immutable_record_change();

DROP TRIGGER IF EXISTS tr_activitylogs_immutable ON dbo.activitylogs;
CREATE TRIGGER tr_activitylogs_immutable
BEFORE UPDATE OR DELETE ON dbo.activitylogs
FOR EACH ROW EXECUTE FUNCTION dbo.prevent_immutable_record_change();

INSERT INTO dbo.warehouses (code, name, address) VALUES
    ('WH-HCM', 'Kho trung tâm', 'TP. Hồ Chí Minh'),
    ('WH-HN', 'Kho Hà Nội', 'Long Biên, Hà Nội'),
    ('WH-DN', 'Kho Đà Nẵng', 'Hải Châu, Đà Nẵng')
ON CONFLICT (code) DO NOTHING;
