# ML Case Study: RetainPulse — Production-Grade Customer Churn Prediction & Retention Decision Optimization System

**Project Implemented as RetainPulse**: Enterprise Customer Retention Intelligence, Explainable ML Churn Prediction, Prescriptive Decision Engine, and Campaign ROI Simulator  
**Repository**: `RetainPulse_Production_Deployment_Verified`

| S.No | Author / Team Member | Roll Number |
| :--- | :--- | :--- |
| **1** | **Shriram Sura** | **160124737131** |
| **2** | **Koushik Reddy** | **160124737099** |

---

## Abstract
Customer attrition in subscription telecommunications severely erodes recurring revenue, yet traditional retention strategies remain reactive—reaching customers only after a cancellation request is filed. **RetainPulse** provides an end-to-end machine learning system that predicts churn probability, explains individualized behavioral drivers, and prescribes cost-optimal retention interventions. Trained on the benchmark Telco Customer Churn dataset (7,043 accounts), the system utilizes a strict leakage-free pipeline combining 5-fold Stratified Cross-Validation on an 80% training set (5,634 rows) and a single held-out evaluation on a 20% test set (1,409 rows). While both Gradient Boosting and Logistic Regression achieved comparable discriminative power (test ROC-AUC of 0.8464 vs. 0.8457), **Logistic Regression was deployed as the production champion** at an optimized 0.35 probability threshold, achieving an exceptional **90.11% recall on actual churners** alongside direct linear coefficient interpretability (w<sub>j</sub> &middot; z<sub>j</sub>). The machine learning model is integrated with an automated 4-quadrant decision engine ("Save first", "Worth a call", "Watch", "Safe") and a Campaign Economic Simulator that quantifies expected churners, protected revenue, and break-even save rates. The full stack comprises a high-performance FastAPI backend, SQLite persistence, and an interactive Next.js 16 user interface.

---

# [PAGE 1] · Introduction, Objectives & System Overview

## 1. Introduction and Problem Statement
In recurring-revenue subscription models, customer acquisition costs (CAC) typically exceed retention costs by five to seven times. Telecommunications operators face structural churn risks arising from expiring promotional contracts, uncompetitive legacy pricing, fiber optic rate friction, and unassisted technical friction. Purely reactive customer service teams cannot scale effectively across thousands of accounts. Consequently, an enterprise retention system must satisfy three operational requirements:
1. **Early Risk Detection**: Accurately estimate customer churn probability prior to contract expiration without temporal or feature leakage.
2. **Individualized Interpretability**: Deconstruct complex black-box model inferences into transparent, human-readable risk drivers so account managers understand *why* a customer is leaving.
3. **Prescriptive Financial Action**: Quantify portfolio revenue at risk ($2.87M across 3,415 high-risk accounts in the dataset) and simulate campaign return-on-investment (ROI) to prioritize outreach budgets.

## 2. System Architecture & Modular Blueprint
RetainPulse is implemented as a decoupled, full-stack microservice platform. The backend exposes RESTful endpoints for real-time inference, model diagnostics, customer database querying, and campaign simulations. The frontend delivers an interactive, dual-theme dashboard built with Next.js 16 and React 19.

| System Screen / Module | Operational Purpose | Technical Method & Core Mechanism |
| :--- | :--- | :--- |
| **01 · Overview** | Executive retention health, portfolio KPIs, and 4-quadrant breakdown. | Aggregates active subscribers (7,043), annual revenue at risk ($2.87M), and one-click cohort routing. |
| **02 · Customers & Journey Drawer** | Granular account inspection with 6-step transparent retention journey. | Out-of-fold cross-validated risk scoring, model attribution vectors, and persistent SQLite status updates. |
| **03 · Add Customer** | Prospective account scoring & real-time risk simulation before onboarding. | Debounced client input streaming to production pipeline; generates dynamic risk score and top 3 reasons. |
| **04 · Why They Leave** | Macro feature drivers, model comparison, and diagnostic matrices. | 5-fold CV vs. test metrics; normalized odds-ratio impact bars; 1,409-sample confusion matrix breakdown. |
| **05 · Campaign Planner** | Financial ROI modeling, budget allocation, and sensitivity simulation. | Vectorized expected loss optimization: R<sub>prot</sub> = &sum; (p<sub>i</sub> &middot; save_rate &middot; bill<sub>i</sub> &middot; 12); riskiest vs. random benchmarks. |

---

# [PAGE 2] · Dataset Catalog, Feature Engineering & Preprocessing Pipeline

## 3. Dataset Catalog & Feature Engineering
The system is developed on the benchmark **Telco Customer Churn dataset**, consisting of **7,043 individual subscriber records** and 21 raw attributes covering customer demographics, account tenure, subscribed services, contract structures, payment configurations, and monthly billing statements.

| Feature Category | Raw Features Included | Data Types & Range | Domain Influence & Role |
| :--- | :--- | :--- | :--- |
| **Demographics** | gender, SeniorCitizen, Partner, Dependents | Binary / Categorical (0/1, Yes/No) | Captures life-stage stability and price sensitivity. |
| **Account Tenure** | tenure | Integer: 0 to 72 months (Mean: 32.4) | Measures customer loyalty lifecycle; primary defense. |
| **Service Bundle** | PhoneService, MultipleLines, InternetService | Categorical (DSL, Fiber optic, No) | Core connectivity channel; Fiber optic indicates high revenue & risk. |
| **Add-on Services** | OnlineSecurity, OnlineBackup, DeviceProtection, TechSupport, StreamingTV, StreamingMovies | Categorical: 6 individual service features (Yes / No / None) | Sticky product attachment; accounts lacking support churn at 2x rate. |
| **Financial & Billing** | Contract, PaperlessBilling, PaymentMethod, MonthlyCharges, TotalCharges | Categorical & Continuous ($18.25 to $118.75/mo; Total: $18.80 to $8,684.80) | Captures switching barriers (Month-to-month) and payment friction. |
| **Target Variable** | Churn | Binary: "Yes" (1,869, 26.5%) / "No" (5,174) | Ground truth attrition status within observation period. |

### 3.1 Domain-Specific Feature Engineering
- **Add-on Services Count (addon_services_count)**: An integer sum (0 &le; k &le; 6) aggregating active adoption of security, backup, device protection, tech support, and streaming add-ons. Subscribers with &ge; 3 add-on services exhibit high switching costs and lower churn rates.
- **Average Historical Monthly Charge (avg_monthly_charges)**: Formulated as TotalCharges / max(1.0, tenure). Identifies accounts that recently experienced sharp bill escalations.
- **New Customer Onboarding Indicator (is_new_customer)**: Binary flag set to 1 if tenure &le; 6 months, else 0. New subscribers encounter initial setup friction and are twice as vulnerable to early departure.

## 4. Data Preprocessing & Leakage-Free Pipeline Design
- **TotalCharges Coercion**: 11 whitespace strings representing brand-new accounts with 0 months tenure are safely imputed via MonthlyCharges &times; max(1.0, tenure).
- **ColumnTransformer Pipeline**: StandardScaler fitted solely on training folds for the 7 numeric variables; OneHotEncoder(handle_unknown='ignore') expanding 15 categorical variables into 40 dummy columns (47 total features).
- **Split Protocol**: D_train = 5,634 accounts (80%) | D_test = 1,409 accounts (20%, held-out). 5-Fold StratifiedKFold CV on D_train only, with out-of-fold scoring across all database records.

---

# [PAGE 3] · Exploratory Data Analysis & Churn Dynamics

## 5. Exploratory Data Analysis & Empirical Findings
- **Overall Churn Rate**: 26.54% (1,869 churners vs. 5,174 retained)
- **Month-to-Month Contract Churn**: 42.71% (1,655 churners; accounts for 88.55% of all cancellations). 1-year contract: 11.27%; 2-year: 2.83%.
- **Fiber Optic Tier Churn**: 41.89% ($91.50/mo average bill) vs. 18.96% for DSL ($58.10/mo) and 7.40% without internet.
- **Billing Friction**: Electronic check payment triggers 45.29% churn vs. 19.11% for mailed checks and 15–16% for automated bank/card payments.
- **Tenure Hazard Curve**: Highest in months 0–6 (53.2%), tapering to 29.8% (7–24m), 17.5% (25–48m), and 8.4% (49–72m).

---

# [PAGE 4] · Model Selection, Cross-Validation & Comparative Results

## 6. Model Architecture & Hyperparameters
- **Logistic Regression (Champion)**: `penalty='l2'`, `C=1.0`, `class_weight='balanced'`, `solver='lbfgs'`, `max_iter=1000`.
- **Gradient Boosting Classifier (Benchmark)**: `n_estimators=100`, `learning_rate=0.05`, `max_depth=3`, `sample_weight='balanced'`.

## 7. Model Evaluation on 5-Fold CV and Held-Out Test Set (&tau; = 0.35)

| Metric | Logistic Regression (5-Fold CV) | Logistic Regression (Held-Out Test) | Gradient Boosting (5-Fold CV) | Gradient Boosting (Held-Out Test) |
| :--- | :--- | :--- | :--- | :--- |
| **ROC-AUC** | **0.8474 &plusmn; 0.0110** | **0.8457** | 0.8488 &plusmn; 0.0108 | 0.8464 |
| **Recall (Churners)** | **0.9023 &plusmn; 0.0160** | **0.9011 (90.1%)** | 0.8863 &plusmn; 0.0215 | 0.8743 (87.4%) |
| **F1 Score** | 0.5981 &plusmn; 0.0147 | **0.5986** | 0.5998 &plusmn; 0.0095 | 0.5935 |
| **Accuracy** | 0.6780 &plusmn; 0.0163 | 0.6792 | 0.6862 &plusmn; 0.0104 | 0.6820 |
| **Precision** | 0.4475 &plusmn; 0.0143 | 0.4481 | 0.4535 &plusmn; 0.0090 | 0.4492 |

## 8. Selection Rationale
Logistic Regression delivers superior churner capture (90.11% vs. 87.43% recall; 10 fewer missed churners on test set), direct linear attribution (w<sub>j</sub> &middot; z<sub>j</sub>), class-balanced probabilities (not calibrated to actual churn rates), and sub-millisecond inference.

---

# [PAGE 5] · Diagnostics, Explainability & The 6-Step Customer Journey

## 9. Held-Out Test Confusion Matrix (n = 1,409 at &tau; = 0.35)
- **True Negative**: 620
- **False Positive**: 415
- **False Negative**: 37 (only 37 churners missed)
- **True Positive**: 337
- **Sensitivity (Recall)**: 90.11% | **Specificity**: 59.90% | **Precision**: 44.81%

## 10. Global Feature Drivers (Normalized Magnitude & Direction)
1. Two-year contract (`cat__Contract_Two year`): -0.8664 | 1.00 Impact | Decreases Risk
2. Short tenure (`num__tenure`): -0.7628 | 0.88 Impact | Decreases Risk
3. Month-to-month contract (`cat__Contract_Month-to-month`): +0.6940 | 0.80 Impact | Increases Risk
4. Fiber optic (`cat__InternetService_Fiber optic`): +0.5984 | 0.69 Impact | Increases Risk
5. DSL internet (`cat__InternetService_DSL`): -0.5590 | 0.65 Impact | Decreases Risk
6. New customer (`num__is_new_customer`): +0.3254 | 0.38 Impact | Increases Risk

### 10.1 The 6-Step Customer Journey (Walkthrough: Account `7590-VHVEG`)
1. **Data**: 1 mo tenure, Month-to-month, DSL, Electronic check, $29.85/mo.
2. **Model**: Scored out-of-fold by 5-fold cross-validated Logistic Regression.
3. **Risk Score**: 59.8% Churn Probability (High Risk vs. 35% threshold, Rank #1,842).
4. **Reasons**: Month-to-month (+0.69), New onboarding (+0.33), Electronic check (+0.21).
5. **Offer**: *"Offer a 1-year contract"* (Trigger: Month-to-month).
6. **Campaign**: Top-1,000 Campaign eligible; Annual revenue at stake: $358.20; Contact cost: $10.00.

---

# [PAGE 6] · 4-Quadrant Segmentation & Campaign Economics

## 11. 4-Quadrant Value-Risk Matrix
- **Save first** (Risk &ge; 35% & Bill > $70.35): 2,007 accounts | 28.5% | $176,822.65/mo ($2.12M/yr)
- **Worth a call** (Risk &ge; 35% & Bill &le; $70.35): 1,408 accounts | 20.0% | $62,268.40/mo ($747K/yr)
- **Watch** (Risk 20%–35%): 1,188 accounts | 16.9% | $89,133.85/mo
- **Safe** (Risk < 20%): 2,469 accounts | 35.1% | $129,576.70/mo
- **Total Annual Revenue at Risk**: **$2,869,092.60** across 3,415 subscribers.

## 12. Campaign Economic Simulation ($10,000 Budget, 1,000 Contacted, 25% Save Rate)

| Campaign Strategy | Accounts Contacted | Mean Churn Risk | Expected Churners | Expected Saves | Revenue Protected ($/yr) | Net ROI |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **RetainPulse Priority (Top 1,000 Riskiest)** | **1,000** | **74.8%** | **748** | **187 customers** | **$218,650.00** | **+2,086.5% ROI** |
| **Random Outreach (Control Group)** | 1,000 | 26.5% | 265 | 66 customers | $51,480.00 | +414.8% ROI |
| **Net Machine Learning Advantage** | *Identical Spend* | **+48.3% Risk Density** | **+483 Churners** | **+121 Customers** | **+$167,170.00** | **+1,671.7% Gain** |

---

# [PAGE 7] · Architecture, Limitations, Conclusion & Appendix

## 13. System Implementation Decisions
- Decoupled FastAPI backend + Next.js 16 frontend with zero-config proxy rewrites.
- Interactive Classroom Presenter Mode for step-by-step narration.
- Persistent SQLite state on action clicks with instant UI reactivity.
- High-contrast dual theme (Light / Dark) with WCAG AA compliance.

## 14. Limitations
- Observational Telco cross-sectional data without live network metrics or customer call transcripts.
- Precision-recall trade-off at &tau; = 0.35 (415 false alarms on held-out test).
- Homogeneous save rate assumption across demographic cohorts.

## 15. Conclusion & Future Roadmap
RetainPulse bridges statistical modeling and corporate finance by combining 90.11% recall on churners with individualized feature attributions and closed-form campaign ROI modeling. Future directions include uplift/causal modeling and CRM webhook automation.

## References
1. Pedregosa, F. et al. (2011). Scikit-learn: Machine Learning in Python. *JMLR*, 12, 2825-2830.
2. Hastie, T., Tibshirani, R., & Friedman, J. (2009). *The Elements of Statistical Learning*. Springer.
3. Friedman, J. H. (2001). Greedy function approximation: a gradient boosting machine. *Annals of Statistics*, 29(5), 1189-1232.
4. Fader, P. S., & Hardie, B. G. (2009). Probability models for customer-base analysis. *J. Interactive Marketing*, 23(1), 61-70.
5. Lundberg, S. M., & Lee, S. I. (2017). A unified approach to interpreting model predictions. *NeurIPS*, 30.
6. IBM Cognos Analytics. (2018). Telco Customer Churn Dataset. IBM Community.

## Appendix A. Verification & Reproducibility Script
```python
# Execute within activated virtual environment (.venv)
from backend.src.train_churn import train_churn_model
import json, joblib

# 1. Run strict leakage-free training & evaluation
pipeline, metadata, oof_probs = train_churn_model(threshold=0.35)

# 2. Inspect held-out test evaluation
print(f"Winner: {metadata['winner']} | Test ROC-AUC: {metadata['roc_auc']}")
print(f"Recall: {metadata['recall']:.4f} | Precision: {metadata['precision']:.4f} | F1: {metadata['f1']:.4f}")
print(f"Test Confusion Matrix: {metadata['confusion_matrix']}")
# Output: [[620, 415], [37, 337]] -> Sums to exactly 1,409 held-out test records
```
