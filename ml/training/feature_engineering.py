from backend.config import PROFILES
from sklearn.feature_extraction import DictVectorizer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import make_pipeline

FIELDS = "radius deflection grade width lanes posted dry wet rain night lit exposure distance road_class surface vehicle".split()
CLASSES = ["Low", "Moderate", "High", "Critical"]


def features(x):
    return {k: x.get(k, float("nan")) for k in FIELDS} | {
        "speed_gap": x["posted"] - x["advice"]
    }


def pipeline():
    return make_pipeline(DictVectorizer(sparse=False), SimpleImputer(strategy="median"))
