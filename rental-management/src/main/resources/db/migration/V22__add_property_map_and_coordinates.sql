-- Migration V22: Add coordinates and uploaded map document fields to properties
ALTER TABLE properties
    ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS map_file_name VARCHAR(255),
    ADD COLUMN IF NOT EXISTS map_original_file_name VARCHAR(255),
    ADD COLUMN IF NOT EXISTS map_content_type VARCHAR(100),
    ADD COLUMN IF NOT EXISTS map_file_size BIGINT,
    ADD COLUMN IF NOT EXISTS map_uploaded_at TIMESTAMP;
