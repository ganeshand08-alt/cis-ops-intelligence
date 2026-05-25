"""
routers/coefficients.py — Estimation coefficient management and tuning.
"""

from __future__ import annotations

from typing import List, Optional, Dict
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from database import get_db

try:
    from models import EstimationCoefficient
except ImportError:
    EstimationCoefficient = None  # type: ignore

router = APIRouter()

# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------

class CoefficientOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    key: str
    value: float
    description: Optional[str] = None
    category: str
    editable: bool


class CoefficientPatch(BaseModel):
    value: float


class ApplyCoefficientsPayload(BaseModel):
    coefficients: Dict[str, float]


class TuningResult(BaseModel):
    status: str
    accounts_used: int
    coefficients_before: Dict[str, float]
    coefficients_recommended: Dict[str, float]
    rmse_before: Optional[float] = None
    rmse_after: Optional[float] = None
    notes: List[str] = []


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("", response_model=List[CoefficientOut])
def list_coefficients(db: Session = Depends(get_db)):
    """Return all estimation coefficients with current values."""
    return db.query(EstimationCoefficient).order_by(EstimationCoefficient.category, EstimationCoefficient.key).all()


@router.patch("/{key}", response_model=CoefficientOut)
def update_coefficient(key: str, payload: CoefficientPatch, db: Session = Depends(get_db)):
    coeff = db.query(EstimationCoefficient).filter(EstimationCoefficient.key == key).first()
    if not coeff:
        raise HTTPException(status_code=404, detail=f"Coefficient '{key}' not found")
    if not coeff.editable:
        raise HTTPException(status_code=403, detail=f"Coefficient '{key}' is not editable")
    coeff.value = payload.value
    db.commit()
    db.refresh(coeff)
    return coeff


@router.post("/tune", response_model=TuningResult)
def tune_coefficients(db: Session = Depends(get_db)):
    """
    Run the coefficient tuning engine against all accounts with known FTE.
    Delegates to services/coefficient_tuner.py if available.
    """
    try:
        from services.coefficient_tuner import run_tuning
        result = run_tuning(db)
        return result
    except ImportError:
        # Tuner not yet built — return informational response
        coeffs_before = {
            row.key: row.value
            for row in db.query(EstimationCoefficient).all()
        }
        return TuningResult(
            status="unavailable",
            accounts_used=0,
            coefficients_before=coeffs_before,
            coefficients_recommended=coeffs_before,
            notes=["Coefficient tuner (Wave 1-B) not yet installed. Run after deploying services/coefficient_tuner.py."],
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/apply", status_code=status.HTTP_200_OK)
def apply_coefficients(payload: ApplyCoefficientsPayload, db: Session = Depends(get_db)):
    """Apply a recommended coefficient set returned by the tuner."""
    updated = []
    skipped = []
    for key, value in payload.coefficients.items():
        coeff = db.query(EstimationCoefficient).filter(EstimationCoefficient.key == key).first()
        if not coeff:
            skipped.append(f"'{key}' not found")
            continue
        if not coeff.editable:
            skipped.append(f"'{key}' is not editable")
            continue
        coeff.value = float(value)
        updated.append(key)

    db.commit()
    return {
        "updated": updated,
        "skipped": skipped,
        "total_updated": len(updated),
    }
