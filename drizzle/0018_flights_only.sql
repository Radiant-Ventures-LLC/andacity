-- Flights-only MVP (docs/adr/0003-flights-only-mvp.md): remove hotel and car
-- inventory, the trip-item columns that pointed at it, and the 'hotel' and
-- 'car' values of trip_item_type.
--
-- Booking history is never deleted here. If any booking, confirmation or
-- itinerary row references a hotel or car, the migration stops so a person
-- can decide what to do with those records.
DO $$
DECLARE
  blocking bigint;
BEGIN
  SELECT
    (SELECT count(*) FROM andacity_app.booking_item_executions WHERE vertical::text IN ('hotel', 'car'))
    + (SELECT count(*) FROM andacity_app.booking_confirmation_items WHERE vertical::text IN ('hotel', 'car'))
    + (SELECT count(*) FROM andacity_app.itinerary_items WHERE vertical::text IN ('hotel', 'car'))
  INTO blocking;

  IF blocking > 0 THEN
    RAISE EXCEPTION
      'Migration 0018 stopped: % booking, confirmation or itinerary row(s) reference a hotel or car. Remove or archive those records first; this migration does not delete booking history.',
      blocking;
  END IF;

  SELECT
    (SELECT count(*) FROM andacity_app.checkout_traveler_profiles WHERE role::text IN ('guest', 'driver'))
    + (SELECT count(*) FROM andacity_app.checkout_traveler_assignments WHERE role::text IN ('guest', 'driver'))
  INTO blocking;

  IF blocking > 0 THEN
    RAISE EXCEPTION
      'Migration 0018 stopped: % checkout traveler row(s) use the hotel guest or car driver role. Remove those checkout sessions first.',
      blocking;
  END IF;
END
$$;
--> statement-breakpoint
-- Saved (unbooked) hotel and car trip items go with their inventory. Their
-- inventory snapshots are removed by ON DELETE CASCADE.
DELETE FROM andacity_app.trip_items WHERE item_type::text IN ('hotel', 'car');
--> statement-breakpoint
ALTER TABLE andacity_app.trip_items DROP CONSTRAINT IF EXISTS trip_items_inventory_ref_ck;
--> statement-breakpoint
ALTER TABLE andacity_app.trip_items DROP CONSTRAINT IF EXISTS trip_items_inventory_id_ck;
--> statement-breakpoint
ALTER TABLE andacity_app.trip_item_inventory_snapshots DROP CONSTRAINT IF EXISTS trip_item_inventory_snapshots_inventory_id_ck;
--> statement-breakpoint
-- Dropping a column also drops its foreign key and its index.
ALTER TABLE andacity_app.trip_items
  DROP COLUMN IF EXISTS hotel_id,
  DROP COLUMN IF EXISTS car_inventory_id;
--> statement-breakpoint
ALTER TABLE andacity_app.trip_item_inventory_snapshots
  DROP COLUMN IF EXISTS hotel_availability_snapshot_id;
--> statement-breakpoint
-- Postgres can't remove enum values, so replace the type.
ALTER TYPE andacity_app.trip_item_type RENAME TO trip_item_type_old;
--> statement-breakpoint
CREATE TYPE andacity_app.trip_item_type AS ENUM ('flight');
--> statement-breakpoint
ALTER TABLE andacity_app.trip_items
  ALTER COLUMN item_type TYPE andacity_app.trip_item_type
  USING item_type::text::andacity_app.trip_item_type;
--> statement-breakpoint
ALTER TABLE andacity_app.trip_item_inventory_snapshots
  ALTER COLUMN item_type TYPE andacity_app.trip_item_type
  USING item_type::text::andacity_app.trip_item_type;
--> statement-breakpoint
ALTER TABLE andacity_app.booking_item_executions
  ALTER COLUMN vertical TYPE andacity_app.trip_item_type
  USING vertical::text::andacity_app.trip_item_type;
--> statement-breakpoint
ALTER TABLE andacity_app.booking_confirmation_items
  ALTER COLUMN vertical TYPE andacity_app.trip_item_type
  USING vertical::text::andacity_app.trip_item_type;
--> statement-breakpoint
ALTER TABLE andacity_app.itinerary_items
  ALTER COLUMN vertical TYPE andacity_app.trip_item_type
  USING vertical::text::andacity_app.trip_item_type;
--> statement-breakpoint
DROP TYPE andacity_app.trip_item_type_old;
--> statement-breakpoint
ALTER TABLE andacity_app.trip_items
  ADD CONSTRAINT trip_items_inventory_id_ck
  CHECK (item_type = 'flight' AND inventory_id LIKE 'flight:%');
--> statement-breakpoint
ALTER TABLE andacity_app.trip_item_inventory_snapshots
  ADD CONSTRAINT trip_item_inventory_snapshots_inventory_id_ck
  CHECK (item_type = 'flight' AND inventory_id LIKE 'flight:%');
--> statement-breakpoint
-- No CASCADE: anything still depending on these tables should fail loudly.
DROP TABLE IF EXISTS
  andacity_app.hotel_amenity_links,
  andacity_app.hotel_images,
  andacity_app.hotel_offers,
  andacity_app.hotel_availability_snapshots,
  andacity_app.hotels,
  andacity_app.hotel_amenities,
  andacity_app.hotel_brands;
--> statement-breakpoint
DROP TABLE IF EXISTS
  andacity_app.car_offers,
  andacity_app.car_inventory_images,
  andacity_app.car_inventory,
  andacity_app.car_locations,
  andacity_app.car_vehicle_classes,
  andacity_app.car_providers;
--> statement-breakpoint
DROP TYPE IF EXISTS andacity_app.car_location_type;
--> statement-breakpoint
DROP TYPE IF EXISTS andacity_app.car_transmission;
--> statement-breakpoint
-- Travelers: the hotel guest and car driver roles, and driver age, go too.
ALTER TABLE andacity_app.checkout_traveler_profiles DROP COLUMN IF EXISTS driver_age;
--> statement-breakpoint
ALTER TABLE andacity_app.saved_traveler_profiles DROP COLUMN IF EXISTS driver_age;
--> statement-breakpoint
ALTER TYPE andacity_app.traveler_role RENAME TO traveler_role_old;
--> statement-breakpoint
CREATE TYPE andacity_app.traveler_role AS ENUM ('passenger', 'primary_contact');
--> statement-breakpoint
ALTER TABLE andacity_app.checkout_traveler_profiles ALTER COLUMN role DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE andacity_app.checkout_traveler_profiles
  ALTER COLUMN role TYPE andacity_app.traveler_role
  USING role::text::andacity_app.traveler_role;
--> statement-breakpoint
ALTER TABLE andacity_app.checkout_traveler_profiles ALTER COLUMN role SET DEFAULT 'passenger';
--> statement-breakpoint
ALTER TABLE andacity_app.checkout_traveler_assignments ALTER COLUMN role DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE andacity_app.checkout_traveler_assignments
  ALTER COLUMN role TYPE andacity_app.traveler_role
  USING role::text::andacity_app.traveler_role;
--> statement-breakpoint
ALTER TABLE andacity_app.checkout_traveler_assignments ALTER COLUMN role SET DEFAULT 'passenger';
--> statement-breakpoint
DROP TYPE andacity_app.traveler_role_old;
