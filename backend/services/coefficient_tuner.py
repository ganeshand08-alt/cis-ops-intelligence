"""
backend/services/coefficient_tuner.py

Coefficient Tuning Engine for CIS Operations Intelligence.
Uses constrained Ridge Regression + LOOCV to auto-tune FTE coefficients.

Optimization:  scipy.optimize.minimize (L-BFGS-B, handles bounds)
Regularization: Ridge penalty  lambda * sum(coeff - initial)^2
                lambda = 0.5 / n_accounts
"""

from __future__ import annotations
import math, copy, logging
from typing import Any
import numpy as np
from scipy.optimize import minimize

logger = logging.getLogger(__name__)

DEFAULT_COEFFICIENTS: dict = {
    "l1_hrs": 8.0, "l2_hrs": 20.0, "l3_hrs": 40.0, "sme_hrs": 60.0,
    "ec2_per_fte": 200.0, "azure_vm_per_fte": 150.0, "ecs_per_fte": 1000.0,
    "rds_per_fte": 50.0, "fsx_per_fte": 80.0, "vmss_per_fte": 30.0,
    "overhead_factor": 1.15, "buffer_pct": 0.10, "working_hrs_month": 160.0,
}

TUNABLE_KEYS: list = [
    "l1_hrs", "l2_hrs", "l3_hrs", "sme_hrs",
    "ec2_per_fte", "azure_vm_per_fte", "ecs_per_fte",
    "rds_per_fte", "fsx_per_fte", "vmss_per_fte",
]

LOWER_BOUNDS: dict = {
    "l1_hrs": 1.0, "l2_hrs": 1.0, "l3_hrs": 1.0, "sme_hrs": 1.0,
    "ec2_per_fte": 10.0, "azure_vm_per_fte": 10.0, "ecs_per_fte": 10.0,
    "rds_per_fte": 10.0, "fsx_per_fte": 10.0, "vmss_per_fte": 10.0,
}

FEATURE_KEYS: list = [
    "l1_activity_count", "l2_activity_count", "l3_activity_count", "sme_activity_count",
    "ec2_count", "azure_vm_count", "ecs_count", "rds_count", "fsx_count",
    "vmss_count", "other_cloud_count",
    "ticket_volume_monthly", "avg_ticket_effort_hrs", "automation_hrs_saved_monthly",
]


def predict_fte(features: dict, coefficients: dict) -> float:
    """Predict FTE for a single account given its features and coefficients."""
    wh = coefficients["working_hrs_month"]
    activity_fte = (
        features.get("l1_activity_count", 0.0) * coefficients["l1_hrs"]
        + features.get("l2_activity_count", 0.0) * coefficients["l2_hrs"]
        + features.get("l3_activity_count", 0.0) * coefficients["l3_hrs"]
        + features.get("sme_activity_count", 0.0) * coefficients["sme_hrs"]
    ) / wh
    cloud_fte = (
        features.get("ec2_count", 0.0) / max(coefficients["ec2_per_fte"], 1.0)
        + features.get("azure_vm_count", 0.0) / max(coefficients["azure_vm_per_fte"], 1.0)
        + features.get("ecs_count", 0.0) / max(coefficients["ecs_per_fte"], 1.0)
        + features.get("rds_count", 0.0) / max(coefficients["rds_per_fte"], 1.0)
        + features.get("fsx_count", 0.0) / max(coefficients["fsx_per_fte"], 1.0)
        + features.get("vmss_count", 0.0) / max(coefficients["vmss_per_fte"], 1.0)
    )
    ticket_fte = (
        features.get("ticket_volume_monthly", 0.0) * features.get("avg_ticket_effort_hrs", 0.0)
    ) / wh
    automation_fte = features.get("automation_hrs_saved_monthly", 0.0) / wh
    raw = activity_fte + cloud_fte + ticket_fte - automation_fte
    return max(raw * coefficients["overhead_factor"] * (1.0 + coefficients["buffer_pct"]), 0.1)


def _vec_to_coefficients(vec, base: dict) -> dict:
    coeff = copy.copy(base)
    for i, key in enumerate(TUNABLE_KEYS):
        coeff[key] = float(vec[i])
    return coeff


def _coefficients_to_vec(coefficients: dict):
    return np.array([coefficients[k] for k in TUNABLE_KEYS], dtype=float)


def _objective(vec, accounts, initial_vec, base, lambda_ridge):
    coeff = _vec_to_coefficients(vec, base)
    mse = sum((predict_fte(a["features"], coeff) - a["actual_fte"]) ** 2 for a in accounts) / max(len(accounts), 1)
    ridge = lambda_ridge * float(np.sum((vec - initial_vec) ** 2))
    return mse + ridge


def _optimize(train_accounts: list, initial_coefficients: dict) -> dict:
    n = len(train_accounts)
    if n == 0:
        return copy.copy(initial_coefficients)
    lambda_ridge = 0.5 / n
    x0 = _coefficients_to_vec(initial_coefficients)
    initial_vec = x0.copy()
    bounds = [(LOWER_BOUNDS[k], None) for k in TUNABLE_KEYS]
    result = minimize(
        _objective, x0,
        args=(train_accounts, initial_vec, initial_coefficients, lambda_ridge),
        method="L-BFGS-B", bounds=bounds,
        options={"maxiter": 2000, "ftol": 1e-10, "gtol": 1e-7},
    )
    if not result.success:
        logger.warning("Optimiser did not converge cleanly: %s", result.message)
    return _vec_to_coefficients(result.x, initial_coefficients)


def _run_loocv(accounts: list, initial_coefficients: dict) -> tuple:
    results, abs_errors, pct_errors = [], [], []
    for i, test_acc in enumerate(accounts):
        train = [accounts[j] for j in range(len(accounts)) if j != i]
        tuned = _optimize(train, initial_coefficients) if train else copy.copy(initial_coefficients)
        predicted = predict_fte(test_acc["features"], tuned)
        actual = test_acc["actual_fte"]
        abs_err = abs(predicted - actual)
        pct_err = abs_err / max(abs(actual), 0.001) * 100.0
        abs_errors.append(abs_err)
        pct_errors.append(pct_err)
        results.append({
            "account_name": test_acc["account_name"],
            "actual_fte": round(actual, 2),
            "predicted_fte": round(predicted, 2),
            "abs_error": round(abs_err, 2),
            "pct_error": round(pct_err, 1),
        })
    mae = float(np.mean(abs_errors)) if abs_errors else 0.0
    mape = float(np.mean(pct_errors)) if pct_errors else 0.0
    return results, mae, mape


def confidence_score(n_accounts_with_fte: int, loocv_mape: float) -> dict:
    if n_accounts_with_fte < 3:
        level = "insufficient"
        message = f"Only {n_accounts_with_fte} account(s) with known FTE. Need at least 3 to tune."
    elif n_accounts_with_fte < 6:
        level = "low"
        message = "Few data points -- tuned coefficients may be overfit. LOOCV error is high."
    elif n_accounts_with_fte < 10:
        level = "medium"
        message = "Moderate data -- coefficients are reasonable but will improve with more accounts."
    else:
        level = "high"
        message = "Good data coverage -- tuned coefficients are reliable."

    _level_rank = {"insufficient": 0, "low": 1, "medium": 2, "high": 3}
    _rank_level = {v: k for k, v in _level_rank.items()}
    current_rank = _level_rank[level]
    if loocv_mape > 50:
        current_rank = 0
    elif loocv_mape > 30:
        current_rank = min(current_rank, 1)
    degraded_level = _rank_level[current_rank]
    if degraded_level != level:
        level = degraded_level
        message += f" (degraded due to MAPE={loocv_mape:.1f}%)"
    return {"level": level, "message": message, "mape": round(loocv_mape, 2), "n_accounts": n_accounts_with_fte}


def get_recommendation(current_mse: float, tuned_mse: float, confidence: dict) -> dict:
    improvement_pct = (current_mse - tuned_mse) / max(current_mse, 0.001) * 100.0
    if confidence["level"] == "insufficient":
        action, reason = "keep_current", confidence["message"]
    elif improvement_pct > 15 and confidence["level"] in ("medium", "high"):
        action = "auto_apply"
        reason = f"Tuned coefficients reduce prediction error by {improvement_pct:.1f}%. Recommend applying."
    elif improvement_pct > 5:
        action = "review"
        reason = f"{improvement_pct:.1f}% improvement -- review new values before applying."
    else:
        action = "keep_current"
        reason = f"Improvement ({improvement_pct:.1f}%) is marginal. Current coefficients are adequate."
    return {"action": action, "reason": reason, "improvement_pct": round(improvement_pct, 2)}


def compute_feature_importance(accounts_data: list, tuned_coefficients: dict) -> dict:
    """Approximate feature importance via +10% perturbation sensitivity analysis."""
    sensitivity: dict = {}
    for feat_key in FEATURE_KEYS:
        base_avg = float(np.mean([predict_fte(a["features"], tuned_coefficients) for a in accounts_data]))
        perturbed_preds = []
        for acc in accounts_data:
            pf = dict(acc["features"])
            orig = pf.get(feat_key, 0.0)
            pf[feat_key] = orig * 1.10 if orig != 0.0 else 1.0
            perturbed_preds.append(predict_fte(pf, tuned_coefficients))
        sensitivity[feat_key] = abs(float(np.mean(perturbed_preds)) - base_avg)
    total = sum(sensitivity.values())
    if total < 1e-9:
        n = len(FEATURE_KEYS)
        return {k: round(100.0 / n, 2) for k in FEATURE_KEYS}
    importance = {k: round(v / total * 100.0, 2) for k, v in sensitivity.items()}
    return dict(sorted(importance.items(), key=lambda x: -x[1]))


def _compute_mse(accounts: list, coefficients: dict) -> float:
    if not accounts:
        return 0.0
    return float(np.mean([(predict_fte(a["features"], coefficients) - a["actual_fte"]) ** 2 for a in accounts]))


def _coefficient_changes(current: dict, new: dict) -> list:
    changes = []
    for key in TUNABLE_KEYS:
        old_val = current.get(key, DEFAULT_COEFFICIENTS.get(key, 0.0))
        new_val = new.get(key, old_val)
        pct_change = (new_val - old_val) / max(abs(old_val), 1e-9) * 100.0
        changes.append({"key": key, "old_value": round(old_val, 4), "new_value": round(new_val, 4), "pct_change": round(pct_change, 2)})
    return changes


def tune_coefficients(accounts_data: list, current_coefficients: dict = None) -> dict:
    """
    Tune FTE estimation coefficients using constrained Ridge Regression + LOOCV.

    Parameters
    ----------
    accounts_data : list[dict]
        Each entry: {"account_name": str, "features": dict, "actual_fte": float|None}
    current_coefficients : dict, optional
        Current coefficient values; defaults to DEFAULT_COEFFICIENTS.

    Returns
    -------
    dict with keys:
        new_coefficients, current_coefficients, loocv_results,
        loocv_mae, loocv_mape, current_mse, tuned_mse,
        confidence, recommendation, coefficient_changes, feature_importance
    """
    if current_coefficients is None:
        current_coefficients = copy.deepcopy(DEFAULT_COEFFICIENTS)
    merged_current: dict = {**DEFAULT_COEFFICIENTS, **current_coefficients}
    known = [
        a for a in accounts_data
        if a.get("actual_fte") is not None and not math.isnan(float(a["actual_fte"]))
    ]
    logger.info("tune_coefficients: %d total, %d with known FTE", len(accounts_data), len(known))

    if len(known) < 2:
        conf = confidence_score(len(known), 999.0)
        rec = get_recommendation(0.0, 0.0, conf)
        return {
            "new_coefficients": merged_current, "current_coefficients": merged_current,
            "loocv_results": [], "loocv_mae": None, "loocv_mape": None,
            "current_mse": None, "tuned_mse": None,
            "confidence": conf, "recommendation": rec,
            "coefficient_changes": [], "feature_importance": {},
        }

    tuned_coefficients = _optimize(known, merged_current)
    loocv_results, loocv_mae, loocv_mape = _run_loocv(known, merged_current)
    current_mse = _compute_mse(known, merged_current)
    tuned_mse = _compute_mse(known, tuned_coefficients)
    conf = confidence_score(len(known), loocv_mape)
    rec = get_recommendation(current_mse, tuned_mse, conf)
    coeff_changes = _coefficient_changes(merged_current, tuned_coefficients)
    feat_importance = compute_feature_importance(known, tuned_coefficients)

    return {
        "new_coefficients": {k: round(v, 4) for k, v in tuned_coefficients.items()},
        "current_coefficients": {k: round(v, 4) for k, v in merged_current.items()},
        "loocv_results": loocv_results,
        "loocv_mae": round(loocv_mae, 3),
        "loocv_mape": round(loocv_mape, 2),
        "current_mse": round(current_mse, 4),
        "tuned_mse": round(tuned_mse, 4),
        "confidence": conf,
        "recommendation": rec,
        "coefficient_changes": coeff_changes,
        "feature_importance": feat_importance,
    }


if __name__ == "__main__":
    import json

    test_accounts = [
        {
            "account_name": "Advantasure",
            "actual_fte": 15.0,
            "features": {
                "l1_activity_count": 10, "l2_activity_count": 20,
                "l3_activity_count": 10, "sme_activity_count": 5,
                "ec2_count": 0, "azure_vm_count": 1320, "ecs_count": 0,
                "rds_count": 0, "fsx_count": 0, "vmss_count": 3,
                "other_cloud_count": 0,
                "ticket_volume_monthly": 0.0, "avg_ticket_effort_hrs": 0.0,
                "automation_hrs_saved_monthly": 0.0,
            },
        },
        {
            "account_name": "HPS",
            "actual_fte": 14.0,
            "features": {
                "l1_activity_count": 12, "l2_activity_count": 22,
                "l3_activity_count": 14, "sme_activity_count": 7,
                "ec2_count": 988, "azure_vm_count": 0, "ecs_count": 6802,
                "rds_count": 0, "fsx_count": 160, "vmss_count": 0,
                "other_cloud_count": 0,
                "ticket_volume_monthly": 0.0, "avg_ticket_effort_hrs": 0.0,
                "automation_hrs_saved_monthly": 0.0,
            },
        },
        {
            "account_name": "Compass",
            "actual_fte": 18.0,
            "features": {
                "l1_activity_count": 15, "l2_activity_count": 28,
                "l3_activity_count": 18, "sme_activity_count": 7,
                "ec2_count": 528, "azure_vm_count": 70, "ecs_count": 0,
                "rds_count": 6, "fsx_count": 23, "vmss_count": 0,
                "other_cloud_count": 94,
                "ticket_volume_monthly": 0.0, "avg_ticket_effort_hrs": 0.0,
                "automation_hrs_saved_monthly": 0.0,
            },
        },
    ]

    print("=" * 65)
    print("  CIS Ops Intelligence - Coefficient Tuning Engine")
    print("=" * 65)
    print(f"  Accounts with known FTE: {len(test_accounts)}")
    print()

    result = tune_coefficients(test_accounts)

    print("LOOCV Results")
    print("-" * 65)
    print(f"{'Account':<20} {'Actual':>8} {'Predicted':>10} {'Abs Err':>8} {'% Err':>8}")
    print("-" * 65)
    for row in result["loocv_results"]:
        print(f"{row['account_name']:<20} {row['actual_fte']:>8.1f} {row['predicted_fte']:>10.2f} {row['abs_error']:>8.2f} {row['pct_error']:>7.1f}%")
    print("-" * 65)
    print(f"  MAE  : {result['loocv_mae']:.3f} FTE")
    print(f"  MAPE : {result['loocv_mape']:.2f}%")
    print()

    print("MSE Comparison")
    print("-" * 65)
    print(f"  Current coefficients MSE : {result['current_mse']:.4f}")
    print(f"  Tuned  coefficients MSE  : {result['tuned_mse']:.4f}")
    print(f"  Improvement              : {result['recommendation']['improvement_pct']:.1f}%")
    print()

    conf = result["confidence"]
    print("Confidence Assessment")
    print("-" * 65)
    print(f"  Level   : {conf['level'].upper()}")
    print(f"  Message : {conf['message']}")
    print()

    rec = result["recommendation"]
    print("Recommendation")
    print("-" * 65)
    print(f"  Action  : {rec['action'].upper()}")
    print(f"  Reason  : {rec['reason']}")
    print()

    print("Coefficient Changes (Current -> Tuned)")
    print("-" * 65)
    print(f"{'Key':<22} {'Old':>10} {'New':>10} {'Change':>10}")
    print("-" * 65)
    for ch in result["coefficient_changes"]:
        direction = "+" if ch["pct_change"] > 0 else ("-" if ch["pct_change"] < 0 else " ")
        print(f"{ch['key']:<22} {ch['old_value']:>10.4f} {ch['new_value']:>10.4f} {direction}{abs(ch['pct_change']):>8.1f}%")
    print()

    print("Feature Importance (sensitivity analysis, top 8)")
    print("-" * 65)
    for feat, score in list(result["feature_importance"].items())[:8]:
        bar = "#" * int(score / 2)
        print(f"  {feat:<35} {score:>6.2f}%  {bar}")
    print()

    print("=" * 65)
    print("  Tuned Coefficients (JSON):")
    print("=" * 65)
    print(json.dumps(result["new_coefficients"], indent=2))
