-- Previous versions kept the digest but not the media type. Recheck pending
-- files before lookup or submission, preserving decisions and archive history.
UPDATE path_observations SET lifecycle = 'stable', content_digest = NULL
WHERE lifecycle = 'digested' AND content_digest IN (
    SELECT content_digest FROM contents WHERE archive_standing IN ('unresolved', 'absent')
);
