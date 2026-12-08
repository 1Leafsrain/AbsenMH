-- The days of the week a school holds lessons, chosen by the school (1 = Monday ... 7 = Sunday).
-- Monday to Friday keeps what the gate did before: Saturday and Sunday off.
ALTER TABLE "school_settings" ADD COLUMN "school_days" SMALLINT[] NOT NULL DEFAULT '{1,2,3,4,5}';

ALTER TABLE "school_settings" ADD CONSTRAINT "school_settings_school_days_valid" CHECK (
  cardinality("school_days") BETWEEN 1 AND 7
  AND "school_days" <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::SMALLINT[]
  AND array_position("school_days", NULL) IS NULL
);
