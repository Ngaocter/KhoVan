WITH sample_categories(code, name) AS (
    VALUES
        ('DEMO-SNACKS', 'Đồ ăn vặt'),
        ('DEMO-BISCUITS', 'Bánh kẹo'),
        ('DEMO-DAIRY', 'Sữa và chế phẩm'),
        ('DEMO-BREAKFAST', 'Ngũ cốc và đồ ăn sáng'),
        ('DEMO-PANTRY', 'Thực phẩm đóng hộp'),
        ('DEMO-PRODUCE', 'Nông sản tươi')
)
INSERT INTO dbo.categories (code, name)
SELECT code, name FROM sample_categories
ON CONFLICT (code) DO NOTHING;

WITH sample_products(sku, name, imagekey, categorycode, unit, unitcost, minimumstock) AS (
    VALUES
        ('DEMO-SNK-001', 'Bhujia Sev', 'imgi_3_product-img-1.jpg', 'DEMO-SNACKS', 'gói', 35000.00, 5.000),
        ('DEMO-BIS-001', 'Bánh quy NutriChoice', 'imgi_4_product-img-2.jpg', 'DEMO-BISCUITS', 'gói', 45000.00, 5.000),
        ('DEMO-SNK-002', 'Cadbury 5 Star Bites', 'imgi_5_product-img-3.jpg', 'DEMO-BISCUITS', 'gói', 30000.00, 5.000),
        ('DEMO-SNK-003', 'Khoai tây Lay''s', 'imgi_6_product-img-4.jpg', 'DEMO-SNACKS', 'gói', 25000.00, 5.000),
        ('DEMO-SNK-004', 'Bắp rang Act II', 'imgi_7_product-img-5.jpg', 'DEMO-SNACKS', 'gói', 40000.00, 5.000),
        ('DEMO-DAI-001', 'Sữa chua việt quất Epigamia', 'imgi_18_product-img-6.jpg', 'DEMO-DAIRY', 'hũ', 35000.00, 10.000),
        ('DEMO-DAI-002', 'Phô mai lát Britannia', 'imgi_19_product-img-7.jpg', 'DEMO-DAIRY', 'gói', 45000.00, 10.000),
        ('DEMO-BRK-001', 'Ngũ cốc Kellogg''s Corn Flakes', 'imgi_20_product-img-8.jpg', 'DEMO-BREAKFAST', 'hộp', 75000.00, 5.000),
        ('DEMO-BRK-002', 'Bột pancake chocolate Slurrp Farm', 'imgi_21_product-img-9.jpg', 'DEMO-BREAKFAST', 'gói', 85000.00, 5.000),
        ('DEMO-DAI-003', 'Bơ Amul', 'imgi_22_product-img-10.jpg', 'DEMO-DAIRY', 'hộp', 55000.00, 10.000),
        ('DEMO-BEV-001', 'Cà phê Starbucks French Roast', 'imgi_23_product-img-11.jpg', 'DEMO-BREAKFAST', 'gói', 280000.00, 3.000),
        ('DEMO-PAN-001', 'Cà chua nghiền Cento', 'imgi_24_product-img-12.jpg', 'DEMO-PANTRY', 'hộp', 65000.00, 5.000),
        ('DEMO-FRU-001', 'Dứa tươi', 'imgi_25_product-img-13.jpg', 'DEMO-PRODUCE', 'quả', 30000.00, 10.000)
)
INSERT INTO dbo.products (sku, name, imagekey, categoryid, unit, unitcost, minimumstock)
SELECT sample.sku, sample.name, sample.imagekey, category.id,
       sample.unit, sample.unitcost, sample.minimumstock
FROM sample_products sample
JOIN dbo.categories category ON category.code = sample.categorycode
ON CONFLICT (sku) DO UPDATE SET
    name = EXCLUDED.name,
    imagekey = EXCLUDED.imagekey,
    categoryid = EXCLUDED.categoryid,
    unit = EXCLUDED.unit,
    unitcost = EXCLUDED.unitcost,
    minimumstock = EXCLUDED.minimumstock;
