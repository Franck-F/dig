ALTER TABLE "MentorProfile"
ADD COLUMN "supportedFormats" "PreferredFormat"[] NOT NULL DEFAULT ARRAY['REMOTE']::"PreferredFormat"[];
