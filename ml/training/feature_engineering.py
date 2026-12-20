import numpy as np

FIELDS = "radius deflection grade width lanes posted dry wet rain night lit exposure distance road_class surface vehicle".split()
CLASSES = ["Low", "Moderate", "High", "Critical"]


def features(x):
    return {k: x.get(k, float("nan")) for k in FIELDS} | {
        "speed_gap": x["posted"] - x["advice"]
    }


def pipeline():
    from sklearn.feature_extraction import DictVectorizer
    from sklearn.impute import SimpleImputer
    from sklearn.pipeline import make_pipeline

    return make_pipeline(DictVectorizer(sparse=False), SimpleImputer(strategy="median"))


def encode(rows, metadata):
    """Apply the exported column order, categorical indicators and train medians."""
    columns = [name.partition("=") for name in metadata["features"]]
    values = np.asarray([
        [row.get(key) == label if sep else row.get(key, np.nan)
         for key, sep, label in columns]
        for row in rows
    ], dtype=float)
    return np.where(np.isnan(values), metadata["medians"], values)
