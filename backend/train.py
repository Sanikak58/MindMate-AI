from __future__ import annotations

import json
import random
from collections import defaultdict

from model import LABEL_MAP, METRICS_PATH, build_pipeline, save_pipeline


def build_dummy_dataset() -> tuple[list[str], list[str]]:
    rows = {
        "normal": [
            "Had a nice walk and coffee with friends.",
            "Work was smooth today and I feel calm.",
            "I slept well and feel motivated.",
            "Enjoyed a movie and laughed a lot.",
            "I feel balanced and productive this week.",
            "Spent quality time with family and felt happy.",
            "Today was peaceful and I managed tasks well.",
            "Feeling good after exercise and healthy food.",
        ],
        "stress": [
            "Too many deadlines, I feel overwhelmed and tense.",
            "Work pressure is heavy and I cannot relax.",
            "My schedule is packed and I feel exhausted.",
            "Everything feels urgent and stressful right now.",
            "I have too much responsibility and no rest.",
            "I am constantly worried about unfinished work.",
            "I feel overloaded with tasks and pressure.",
            "This week is chaotic and mentally draining.",
        ],
        "anxiety": [
            "My heart races and I keep overthinking everything.",
            "I cannot stop worrying about what might go wrong.",
            "I feel restless and nervous in social situations.",
            "I panic before meetings and presentations.",
            "My mind keeps jumping to worst-case scenarios.",
            "I feel anxious and tense even without reason.",
            "I worry too much about small mistakes.",
            "I feel on edge and unable to calm down.",
        ],
        "depression": [
            "I feel empty and hopeless these days.",
            "I lost interest in things I used to enjoy.",
            "It is hard to get out of bed and do anything.",
            "I feel low, numb, and disconnected from life.",
            "Nothing feels meaningful and I have no energy.",
            "I feel sad most of the time and very tired.",
            "I feel worthless and stuck in a dark mood.",
            "My motivation is gone and I feel hopeless.",
        ],
    }
    texts: list[str] = []
    labels: list[str] = []
    for label, examples in rows.items():
        for text in examples:
            texts.append(text)
            labels.append(label)
    return texts, labels


def train_test_split_by_label(
    texts: list[str],
    labels: list[str],
    *,
    test_size: float = 0.25,
    random_state: int = 42,
) -> tuple[list[str], list[str], list[str], list[str]]:
    grouped: dict[str, list[str]] = defaultdict(list)
    for text, label in zip(texts, labels):
        grouped[label].append(text)

    rng = random.Random(random_state)
    train_texts: list[str] = []
    test_texts: list[str] = []
    train_labels: list[str] = []
    test_labels: list[str] = []

    for label in sorted(grouped):
        items = grouped[label][:]
        rng.shuffle(items)
        split_index = max(1, int(round(len(items) * (1 - test_size))))
        if split_index >= len(items):
            split_index = len(items) - 1
        train_items = items[:split_index]
        test_items = items[split_index:]

        train_texts.extend(train_items)
        test_texts.extend(test_items)
        train_labels.extend([label] * len(train_items))
        test_labels.extend([label] * len(test_items))

    return train_texts, test_texts, train_labels, test_labels


def classification_report(y_true: list[str], y_pred: list[str]) -> str:
    labels = sorted(set(y_true) | set(y_pred))
    lines = ["              precision    recall  f1-score   support", ""]
    total_support = 0
    weighted_precision = 0.0
    weighted_recall = 0.0
    weighted_f1 = 0.0

    for label in labels:
        tp = sum(1 for actual, predicted in zip(y_true, y_pred) if actual == label and predicted == label)
        fp = sum(1 for actual, predicted in zip(y_true, y_pred) if actual != label and predicted == label)
        fn = sum(1 for actual, predicted in zip(y_true, y_pred) if actual == label and predicted != label)
        support = sum(1 for actual in y_true if actual == label)

        precision = tp / (tp + fp) if tp + fp else 0.0
        recall = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0

        total_support += support
        weighted_precision += precision * support
        weighted_recall += recall * support
        weighted_f1 += f1 * support

        lines.append(f"{label:>12} {precision:>11.2f} {recall:>9.2f} {f1:>9.2f} {support:>9}")

    accuracy = sum(actual == predicted for actual, predicted in zip(y_true, y_pred)) / len(y_true)
    lines.append("")
    lines.append(f"{'accuracy':>12} {'':>11} {'':>9} {accuracy:>9.2f} {len(y_true):>9}")
    lines.append(
        f"{'weighted avg':>12} {weighted_precision / total_support if total_support else 0.0:>11.2f} {weighted_recall / total_support if total_support else 0.0:>9.2f} {weighted_f1 / total_support if total_support else 0.0:>9.2f} {total_support:>9}"
    )
    return "\n".join(lines)


def main() -> None:
    X, y = build_dummy_dataset()

    X_train, X_test, y_train, y_test = train_test_split_by_label(
        X, y, test_size=0.25, random_state=42
    )

    pipe = build_pipeline()
    pipe.fit(X_train, y_train)
    y_pred = pipe.predict(X_test)

    acc = sum(actual == predicted for actual, predicted in zip(y_test, y_pred)) / len(y_test)

    print(f"Accuracy:  {acc:.4f}")
    print("\nPer-class report:\n")
    print(classification_report(y_test, y_pred))

    save_pipeline(pipe)

    counts = defaultdict(int)
    for label in y:
        counts[label] += 1

    METRICS_PATH.write_text(
        json.dumps(
            {
                "accuracy": round(float(acc), 4),
                "labels": [LABEL_MAP[key] for key in sorted(counts.keys())],
                "samples": int(sum(counts.values())),
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print("\nSaved pipeline to backend/mental_health_model.joblib")
    print(f"Saved metrics to {METRICS_PATH}")


if __name__ == "__main__":
    main()
