-- Check if tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;

-- Check trips table columns
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'trips' 
ORDER BY ordinal_position;

-- Check promo_codes table columns
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'promo_codes' 
ORDER BY ordinal_position;
