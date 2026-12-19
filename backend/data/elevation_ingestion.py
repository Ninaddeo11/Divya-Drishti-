def sample(path, coordinates, length):
    """Local georeferenced DEM in metres, WGS84 points in travel order."""
    import rasterio
    from pyproj import Transformer

    with rasterio.open(path) as src:
        project = Transformer.from_crs(4326, src.crs, always_xy=True).transform
        values = [
            z[0] for z in src.sample([project(*p) for p in coordinates], masked=True)
        ]
        if any(getattr(z, "mask", False) for z in values) or length <= 0:
            raise ValueError("Missing DEM coverage or length")
        delta = float(values[-1]) - float(values[0])
        return dict(
            elevation=float(values[0]),
            change=delta,
            grade=100 * delta / length,
            resolution=src.res,
            crs=str(src.crs),
        )
