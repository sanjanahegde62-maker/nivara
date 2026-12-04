-- Migration V32: Store property image and map binary payloads in PostgreSQL
-- so uploaded media persists across ephemeral container restarts/redeploys.
ALTER TABLE property_images
    ADD COLUMN IF NOT EXISTS image_data BYTEA;

ALTER TABLE properties
    ADD COLUMN IF NOT EXISTS map_data BYTEA;
