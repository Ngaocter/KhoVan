ALTER TABLE dbo.products
    ADD COLUMN IF NOT EXISTS imagekey varchar(50);
