# Data flow
OSRM supplies ordered WGS84 geometry. Shapely splits each directed line by projected chainage in local UTM. Every 5 m, a triple at offsets of 20 m estimates circumradius. The tightest median of three nearby estimates represents the segment. The straight sentinel is 10 km. Repeated points collapse to straight samples. An event is a local entry, apex and exit sample around that minimum. It does not delineate a whole compound bend. Neighbours follow route order.

The seed command creates five JSON payload tables in SQLite or PostGIS. PostGIS additionally stores a native LineString. Road records feed a process cache of up to 16 scenario and vehicle combinations. The other four tables snapshot the wet night car example. Reseeding replaces demo rows. Restart after changing data or models. Run only on a dedicated database.

FastAPI combines engineering calculations, XGBoost inference and TreeSHAP. The React client reads the same rows for the inspector and driver. Export handlers apply corridor, class, risk, vehicle and weather filters. GPS requests are transient. No telemetry or route history is retained. Use a local server, trusted model files and a private database. Obtain consent and review privacy, access, retention and security before any pilot.

## Scale and adoption
A district PWD and traffic police could nominate 50 to 100 km. Survey signs, geometry, friction and lighting. Compare ranked sites with independent official records and an unranked sample. Run supervised simulator trials before a controlled field study with fleet volunteers. Measure radius error, missed alerts, false warnings per kilometre and lead time. Obtain authority feedback and publish a validation report before any decision to expand.

For state coverage add spatial indexes and bounding box queries, stable way IDs, incremental OSM refreshes, batch scoring and cached tiles. National deployment needs regional partitions, data audits and offline on-device matching. Current full scans and full browser downloads do not scale to millions of segments.

Budget development labour separately from survey travel and pilot devices. Price maintenance and calibration separately. The original brief assumes combined hosting and data below INR 50,000 per month for a small single-state pilot. Both line items require quotes. No supplier or agency commitment.
