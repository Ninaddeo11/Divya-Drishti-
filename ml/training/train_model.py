from ml.training.feature_engineering import *
from ml.training.generate_synthetic_data import generate
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    roc_auc_score,
    f1_score,
)
from sklearn.utils.class_weight import compute_sample_weight
from xgboost import XGBClassifier
import json, joblib, numpy as np, pandas as pd
from pathlib import Path
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt


def train():
    out = Path("ml/outputs")
    groups, rows, y = zip(*generate())
    X = list(map(features, rows))
    y = np.array(y)
    assert len(set(y)) == 4 and len(X) == 6400 and all(set(x) == set(X[0]) for x in X)
    pd.DataFrame(X).assign(group=groups, target=y).to_csv(
        "ml/datasets/synthetic/roads.csv", index=False
    )
    pipe = pipeline()
    train, val, test = slice(4480), slice(4480, 5440), slice(5440, None)
    pipe.fit(X[train])
    Z = pipe.transform(X)
    models = {
        "Forest": RandomForestClassifier(n_estimators=100, random_state=27, n_jobs=2)
    }
    for d in (3, 5):
        models["XGB" + str(d)] = XGBClassifier(
            n_estimators=90, max_depth=d, learning_rate=0.12, n_jobs=2, random_state=27
        )
    validation = {}
    for name, m in models.items():
        m.fit(
            Z[train],
            y[train],
            sample_weight=compute_sample_weight("balanced", y[train]),
        )
        validation[name] = f1_score(y[val], m.predict(Z[val]), average="macro")
    selected = max(["XGB3", "XGB5"], key=validation.get)
    metrics = {"validation_macro_f1": validation}
    for name in ["Forest", selected]:
        m = models[name]
        pred = m.predict(Z[test])
        metrics[name] = dict(
            report=classification_report(
                y[test], pred, target_names=CLASSES, output_dict=True, zero_division=0
            ),
            matrix=confusion_matrix(y[test], pred).tolist(),
            auc=roc_auc_score(y[test], m.predict_proba(Z[test]), multi_class="ovr"),
        )
    names = pipe.get_feature_names_out().tolist()
    importance = dict(zip(names, m.feature_importances_.tolist()))
    meta = dict(
        version="DD-1",
        source="Synthetic proxy labels",
        model=selected,
        features=names,
        medians=pipe.steps[-1][1].statistics_.tolist(),
        classes=CLASSES,
        importance=importance,
        split=[4480, 960, 960],
    )
    np.testing.assert_allclose(encode(X, meta), Z)
    for file, data in [("training_metrics", metrics), ("model_metadata", meta)]:
        (out / (file + ".json")).write_text(json.dumps(data, indent=2))
    joblib.dump(pipe, "ml/models/feature_pipeline.pkl")
    joblib.dump(m, "ml/models/risk_model.pkl")
    m.save_model("ml/models/model.json")
    cm = metrics[selected]["matrix"]
    plt.imshow(cm, cmap="Blues")
    for i, row in enumerate(cm):
        for j, n in enumerate(row):
            plt.text(j, i, n, ha="center", color="white" if n > 150 else "black")
    plt.xticks(range(4), CLASSES)
    plt.yticks(range(4), CLASSES)
    plt.xlabel("Predicted")
    plt.ylabel("Synthetic target")
    plt.savefig(out / "confusion_matrix.png", bbox_inches="tight")
    plt.close()
    pd.Series(importance).sort_values().plot.barh(
        figsize=(8, 7), title="XGBoost gain | Synthetic labels"
    )
    plt.savefig(out / "feature_importance.png", bbox_inches="tight")
    report = f"Grouped synthetic holdout, 960 examples. {selected} accuracy {metrics[selected]['report']['accuracy']:.3f}, macro F1 {metrics[selected]['report']['macro avg']['f1-score']:.3f}. Forest accuracy {metrics['Forest']['report']['accuracy']:.3f}. No field validation."
    print(report)
    (out / "training_report.md").write_text(report)


if __name__ == "__main__":
    train()
