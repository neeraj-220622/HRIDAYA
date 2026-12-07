# HRIDAYA — Smart Matching Logic

> **Document Status:** Day 1 Baseline Specification  
> **Scope Notice:** **Do not implement matching algorithms on Day 1.** This document defines the architectural specification only.

---

## 1. Nature & Limitations of the Matching Model

- **Rule-Based Scoring, Not Trained ML:** HRIDAYA uses deterministic, rule-based weighted scoring—**not** a trained machine learning model.
- **Prototype Assumptions:** The weights below are **initial prototype assumptions**, not empirically validated values. They may be tuned only through documented architecture updates after testing and feedback.
- **Explainability First:** Every generated recommendation must expose both the composite score and the individual factor breakdown so institutions and coordinators can understand *why* a match was recommended.

---

## 2. Two-Stage Matching Pipeline

```mermaid
flowchart LR
    A["Published FoodOffer"] --> B{"Stage 1: Eligibility Filtering"}
    B -->|Unsafe / Expired / Incomplete / Ineligible| C["Excluded (Never Enters Scoring)"]
    B -->|Passes All Eligibility Checks| D["Stage 2: Normalized Rule-Based Scoring"]
    D --> E["Ranked Explainable Recommendations"]
```

### Stage 1: Mandatory Eligibility Filtering (Pre-Scoring)

**Eligibility filtering MUST execute BEFORE any scoring or ranking occurs.**

Food offers that are:
- **Unsafe** (fail food safety / hygiene criteria),
- **Expired** (past safe consumption or collection cutoff),
- **Incomplete** (missing required quantity, preparation/expiry metadata, pickup location, or collection window), or
- **Otherwise ineligible**

**must never enter the ranking stage** and must be excluded immediately.

Similarly, only **approved, active institutions** are eligible to receive match recommendations.

---

### Stage 2: Explainable Scoring Formula

For eligible `(FoodOffer, Institution)` pairs, the composite match score $S$ is calculated as:

$$S = 0.30D + 0.25U + 0.20Q + 0.25T$$

#### Factor Definitions

| Symbol | Factor | Weight | Normalized Range | Description |
| :---: | :--- | :---: | :---: | :--- |
| $D$ | **Distance suitability** | `0.30` | `0 – 100` | Proximity / travel feasibility between the donor restaurant/hotel and the institution |
| $U$ | **Need urgency** | `0.25` | `0 – 100` | Urgency level of the institution's food requirement |
| $Q$ | **Quantity compatibility** | `0.20` | `0 – 100` | Alignment between the surplus food quantity offered and the institution's remaining capacity/need |
| $T$ | **Collection-time suitability** | `0.25` | `0 – 100` | Alignment between the offer's pickup window and the institution's ability to collect/receive in time |

*(Note: Weight sum = `0.30 + 0.25 + 0.20 + 0.25 = 1.00`, yielding a composite score $S$ on a `0 – 100` scale when all factors are normalized to `0 – 100`.)*

---

## 3. Normalization & Explainability Requirements

1. **Factor Normalization (`0–100`):**  
   Each individual factor ($D$, $U$, $Q$, $T$) **must be normalized to the `0–100` range** before applying the formula weights. Exact normalization functions/thresholds (e.g., distance bands, urgency tiers, quantity ratio curves, time-window margins) will be specified in a subsequent iteration before implementation.

2. **Explainable Output:**  
   Recommendations produced by `GET /api/matching/:offerId` (proposed) must retain:
   - Overall score $S$
   - Individual normalized values for $D$, $U$, $Q$, and $T$
   - Weighted contributions (`0.30D`, `0.25U`, `0.20Q`, `0.25T`)
   - Human-readable explanation summarizing why the institution is a strong or moderate match.
