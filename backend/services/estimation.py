"""
services/estimation.py — FTE workload estimation engine.

Coefficients dict keys (from estimation_coefficients table):
  complexity_l1, complexity_l2, complexity_l3, complexity_sme  (hrs/activity/month)
  cloud_ec2, cloud_azure_vm, cloud_ecs, cloud_rds, cloud_s3 …  (FTE per resource unit)
  overhead_pct          fraction of base FTE added as overhead
  ticket_hrs_per_unit   default effort when not specified per ticket type
  automation_efficiency multiplier applied to known automation savings
"""

from __future__ import annotations

import math
from typing import Any


HOURS_PER_FTE_MONTH = 160.0

DEFAULT_COEFFICIENTS: dict[str, float] = {
    "complexity_l1": 2.0,
    "complexity_l2": 4.0,
    "complexity_l3": 8.0,
    "complexity_sme": 16.0,
    "cloud_generic": 0.002,
    "overhead_pct": 0.10,
    "ticket_hrs_per_unit": 1.0,
    "automation_efficiency": 1.0,
}


def _coeff(coefficients: dict[str, Any], key: str) -> float:
    if key in coefficients:
        v = coefficients[key]
        return float(v.value if hasattr(v, "value") else v)
    return DEFAULT_COEFFICIENTS.get(key, 0.0)


def compute_fte_estimate(
    activity_counts: dict[str, int],
    cloud_estate: dict[str, int],
    ticket_data: dict[str, float],
    automation_hrs_saved: float,
    coefficients: dict[str, Any],
    automation_pct: float = 0.0,
) -> dict:
    """
    Compute a full FTE estimate.

    Parameters
    ----------
    activity_counts : dict  keys l1/l2/l3/sme — number of in-scope activities.
    cloud_estate    : dict  keys are resource slugs ('ec2', 'azure_vms' …).
    ticket_data     : dict  keys volume_monthly, avg_effort_hrs.
    automation_hrs_saved : float  monthly hrs saved by live automations.
    coefficients    : dict  from EstimationCoefficient rows or plain {key: float}.
    automation_pct  : float  fraction 0-1 of activity+cloud work already automated.

    Returns
    -------
    dict with total_fte, confidence_low/high, breakdown, skill_mix, assumptions.
    """
    assumptions: list[str] = []

    # ------------------------------------------------------------------
    # 1. Activity FTE
    # ------------------------------------------------------------------
    l1_hrs  = activity_counts.get("l1",  0) * _coeff(coefficients, "complexity_l1")
    l2_hrs  = activity_counts.get("l2",  0) * _coeff(coefficients, "complexity_l2")
    l3_hrs  = activity_counts.get("l3",  0) * _coeff(coefficients, "complexity_l3")
    sme_hrs = activity_counts.get("sme", 0) * _coeff(coefficients, "complexity_sme")

    total_activity_hrs = l1_hrs + l2_hrs + l3_hrs + sme_hrs
    activity_fte = total_activity_hrs / HOURS_PER_FTE_MONTH

    if not any(activity_counts.values()):
        assumptions.append("No activities selected — activity FTE assumed 0.")

    # ------------------------------------------------------------------
    # 2. Cloud estate FTE
    # ------------------------------------------------------------------
    cloud_fte = 0.0
    for resource_name, qty in cloud_estate.items():
        coeff_key = "cloud_" + resource_name.lower().replace(" ", "_").replace("-", "_")
        coeff_val = _coeff(coefficients, coeff_key)
        if coeff_val == 0.0:
            coeff_val = _coeff(coefficients, "cloud_generic")
            assumptions.append(
                f"No specific coefficient for '{resource_name}' — using generic cloud rate."
            )
        cloud_fte += qty * coeff_val

    # ------------------------------------------------------------------
    # 3. Ticket FTE
    # ------------------------------------------------------------------
    volume     = float(ticket_data.get("volume_monthly", 0.0))
    avg_effort = float(ticket_data.get("avg_effort_hrs",  0.0))
    if avg_effort == 0.0 and volume > 0:
        avg_effort = _coeff(coefficients, "ticket_hrs_per_unit")
        assumptions.append(
            f"No avg effort provided — using default {avg_effort} hrs/ticket."
        )
    ticket_fte = (volume * avg_effort) / HOURS_PER_FTE_MONTH

    # ------------------------------------------------------------------
    # 4. Automation savings
    # ------------------------------------------------------------------
    eff = _coeff(coefficients, "automation_efficiency")

    # Path A: known hours from AutomationROI rows (existing accounts)
    automation_savings_fte = (automation_hrs_saved * eff) / HOURS_PER_FTE_MONTH
    if automation_hrs_saved > 0:
        assumptions.append(
            f"Automation saves {automation_hrs_saved:.1f} hrs/month "
            f"(efficiency factor {eff:.2f})."
        )

    # Path B: slider percentage from the estimator form (new accounts)
    pct_savings_fte = 0.0
    if automation_pct and automation_pct > 0.0:
        pct_savings_fte = (activity_fte + cloud_fte) * automation_pct
        assumptions.append(
            f"Automation covers {automation_pct * 100:.0f}% of activity+cloud work "
            f"(-{pct_savings_fte:.2f} FTE)."
        )

    total_automation_savings_fte = automation_savings_fte + pct_savings_fte

    # ------------------------------------------------------------------
    # 5. Overhead
    # ------------------------------------------------------------------
    overhead_pct = _coeff(coefficients, "overhead_pct")
    base_fte     = activity_fte + cloud_fte + ticket_fte
    overhead_fte = base_fte * overhead_pct
    assumptions.append(f"Overhead applied at {overhead_pct * 100:.0f}% of base FTE.")

    # ------------------------------------------------------------------
    # 6. Total
    # ------------------------------------------------------------------
    total_fte = max(0.0, base_fte + overhead_fte - total_automation_savings_fte)

    # ------------------------------------------------------------------
    # 7. Skill mix — ops pyramid model
    #
    # Real cloud ops teams are L1-heavy. We model three workload buckets
    # and assign realistic skill splits to each:
    #
    #   Tickets   -> 75% L1 / 20% L2 / 5% L3
    #   Cloud     -> 65% L1 / 25% L2 / 10% L3
    #   Activities -> hours-proportional with repetition multipliers
    #                 L1=6x  L2=1x  L3=0.5x  SME=0.25x
    #               (L1 activities are simple but high-frequency; the raw
    #                coefficient hours/activity understate L1 team demand)
    #
    # Overhead is distributed proportionally across the mix.
    # Automation savings come 75% from L1, 25% from L2.
    # ------------------------------------------------------------------

    # Ticket splits
    t_l1  = ticket_fte * 0.75
    t_l2  = ticket_fte * 0.20
    t_l3  = ticket_fte * 0.05
    t_sme = 0.0

    # Cloud splits
    c_l1  = cloud_fte * 0.65
    c_l2  = cloud_fte * 0.25
    c_l3  = cloud_fte * 0.10
    c_sme = 0.0

    # Activity splits — repetition-weighted hours
    L1_REP, L2_REP, L3_REP, SME_REP = 6.0, 1.0, 0.5, 0.25
    l1_w  = l1_hrs  * L1_REP
    l2_w  = l2_hrs  * L2_REP
    l3_w  = l3_hrs  * L3_REP
    sme_w = sme_hrs * SME_REP
    total_w = (l1_w + l2_w + l3_w + sme_w) or 1.0

    a_l1  = activity_fte * (l1_w  / total_w)
    a_l2  = activity_fte * (l2_w  / total_w)
    a_l3  = activity_fte * (l3_w  / total_w)
    a_sme = activity_fte * (sme_w / total_w)

    # Raw FTE per level
    raw = {
        "l1":  t_l1  + c_l1  + a_l1,
        "l2":  t_l2  + c_l2  + a_l2,
        "l3":  t_l3  + c_l3  + a_l3,
        "sme": t_sme + c_sme + a_sme,
    }
    raw_total = sum(raw.values()) or 1.0

    # Distribute overhead proportionally
    overhead_mix = {
        k: v + overhead_fte * (v / raw_total)
        for k, v in raw.items()
    }

    # Remove automation savings (mostly L1 routine work)
    auto_l1 = total_automation_savings_fte * 0.75
    auto_l2 = total_automation_savings_fte * 0.25
    overhead_mix["l1"] = max(0.0, overhead_mix["l1"] - auto_l1)
    overhead_mix["l2"] = max(0.0, overhead_mix["l2"] - auto_l2)

    # Scale to total_fte to eliminate floating-point drift
    mix_total = sum(overhead_mix.values()) or 1.0
    skill_mix = {
        k: round(total_fte * (v / mix_total), 2)
        for k, v in overhead_mix.items()
    }

    return {
        "total_fte": round(total_fte, 3),
        "confidence_low":  round(total_fte * 0.85, 3),
        "confidence_high": round(total_fte * 1.15, 3),
        "breakdown": {
            "activity_fte":           round(activity_fte, 3),
            "cloud_fte":              round(cloud_fte, 3),
            "ticket_fte":             round(ticket_fte, 3),
            "automation_savings_fte": round(total_automation_savings_fte, 3),
            "overhead_fte":           round(overhead_fte, 3),
        },
        "skill_mix":   skill_mix,
        "assumptions": assumptions,
    }
