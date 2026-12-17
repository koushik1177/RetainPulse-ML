# RetainPulse — Telco Customer Churn & Retention System

RetainPulse is a production-grade **Customer Retention & Churn Prediction System** built on the real **Telco Customer Churn dataset** (7,043 customer records). It is designed for clear, end-to-end classroom and executive demonstrations where every button performs a real action, every metric is computed from real data, and clicking any customer reveals their retention story in 6 transparent steps.

---

## 🎯 3-Minute Classroom Demo Script

Follow this script to narrate the entire customer retention lifecycle across the 5 pages:

1. **Overview (Page 1)**:
   - *Narrate*: "Here is the retention health of our 7,043 active telecom subscribers. The system highlights **Annual revenue at risk** and breaks accounts into 4 actionable groups without hardcoded values."
   - *Action*: Point to the **Retention Impact Equation** and click the **Save first** card to jump directly to those high-priority accounts in the Customers table.

2. **Customers & Customer Journey Drawer (Page 2)**:
   - *Narrate*: "The table itself teaches the retention story with Step chips across the headers: Step 1 (Contract), Step 3 (Risk %), Step 4 (Top reason), and Step 5 (Recommended offer)."
   - *Action*: Click any customer row (e.g., `7590-VHVEG`) to open the right-side **Customer Retention Journey** drawer.
   - *Action*: Toggle **Classroom Presenter Mode** to **ON** to reveal each step sequentially:
     - **Step 1 · Data**: Profile facts + 3 engineered features (`addon_services_count`, `avg_monthly_charges`, `is_new_customer`).
     - **Step 2 · Model**: Evaluated ML model scored via 5-fold cross-validation ("scored by cross-validation, so the model never saw this customer when scoring").
     - **Step 3 · Risk Score**: The predicted probability compared against the 35% risk cutoff and overall rank.
     - **Step 4 · Reasons**: Top 3 model-computed risk reasons derived from positive feature contributions ($w_j \times z_j > 0$) with plain-English explanations.
     - **Step 5 · Offer**: Recommended action + exact business rule.
     - **Step 6 · Campaign**: Eligibility in the default top 1,000 campaign and revenue at stake.
   - *Action*: Click the footer button **Mark offer as applied**; the status updates immediately to a green "Offer Applied" badge, Step 5 shows "Applied", the table row updates dynamically without a page refresh, and the action persists in SQLite.

3. **Add Customer (Page 3)**:
   - *Narrate*: "Now let's test new customer onboarding or prospective accounts before they sign."
   - *Action*: Click the preset **High-risk new customer** (Tenure 2, Month-to-month, Fiber, Electronic check).
   - *Action*: Notice that the entire page scrolls smoothly across 1440px, 768px, and 375px viewports with a sticky Save bar.
   - *Action*: Observe the right panel rescoring live (~70%+ churn risk) and generating predicted reasons and offers.
   - *Action*: Click **Save Customer**; an account ID like `NEW-0001` is issued. Click **View in Customers** to see them in the live roster, labelled as "scored by the final model".

4. **Why They Leave (Page 4)**:
   - *Narrate*: "Here we view macro drivers across all 7,043 accounts derived directly from model weights."
   - *Action*: Point to the **Model Comparison Table** comparing Logistic Regression vs. Gradient Boosting with 5-fold CV metrics (mean ± std) and held-out test metrics (ROC-AUC > 0.84). The deployed winning model is **Logistic Regression** (90.1% test recall, tied on AUC ~0.846, with direct linear coefficient explainability).
   - *Action*: Review the **Confusion Matrix** for the winning model evaluated on the held-out test set (summing to 1,409 customers) with clear quadrant breakdowns.
   - *Action*: Review the relative impact weights and directions (*Month-to-month contract* increases risk, whereas *Tenure over 2 years* decreases risk).

5. **Campaign Planner (Page 5)**:
   - *Narrate*: "Finally, we translate predictions into budget decisions by contacting the riskiest customers first."
   - *Action*: Drag the **Budget** and **Save rate** sliders. Notice how results auto-update instantly:
     - `spend = customers_contacted × cost_per_customer`
     - `estimated_saved = round(customers_contacted × save_rate)`
     - `revenue_protected = estimated_saved × avg_contacted_revenue × 12`
     - `cost_per_save = spend / estimated_saved`
   - *Action*: Point out the **Contacting riskiest vs random** card demonstrating that targeting high-risk customers yields significantly higher risk density than random outreach. Click **Reset to defaults** to restore starting parameters.

---

## ⚙️ API Configuration & Deployment Architecture

RetainPulse is architected for seamless operation across both local development and production deployments:

### 1. Zero-Config Local Development Default
- By default, no environment variables are required.
- The Next.js frontend sends API requests using relative paths (`/api/v1/...`).
- Next.js development server automatically proxies all `/api/:path*` requests to the local FastAPI backend at `http://127.0.0.1:8000`.
- This completely eliminates cross-origin preflight requests (CORS) and prevents port mismatch issues in local testing.

### 2. Production & Custom Host Configuration
- **`NEXT_PUBLIC_API_URL`** (Optional): If your FastAPI backend is hosted on a different domain or port (e.g., `https://api.retainpulse.example.com`), set this in your environment or `.env.local`. When set, the frontend client calls this endpoint directly. Trailing slashes are automatically sanitized.
- **`INTERNAL_BACKEND_URL`** (Optional): In containerized deployments (Docker, Kubernetes) where Next.js proxies to an internal network address (e.g., `http://backend:8000`), configure this variable for server-side Next.js rewrites.
- **`ALLOWED_ORIGINS`** (Optional Backend CORS): Set in FastAPI backend environment to specify allowed origins (e.g., `ALLOWED_ORIGINS=https://app.retainpulse.example.com`). Defaults to `localhost:3000`, `127.0.0.1:3000`, and `*`.

### 3. Clear Connection Error Handling
- Every screen (Overview, Customers, Why They Leave) handles backend disconnection with human-friendly error banners and an active **Retry Connection** button rather than failing silently or exposing raw localhost URLs.

---

## ⚖️ Model-Driven vs. Rule-Based Transparency

RetainPulse clearly separates machine learning predictions from deterministic business rules:

| Component | Mechanism | Rationale / Detail |
| :--- | :--- | :--- |
| **Churn Risk Score** | 🤖 **Model-Driven** | Strict no-leakage pipeline (ColumnTransformer: OneHotEncoder + StandardScaler). 5-fold Stratified CV on 80% train set, evaluated on held-out 20% test set (AUC >= 0.84). Out-of-fold scoring ensures no customer is scored by a model that saw them in training. |
| **Risk Reasons** | 🤖 **Model-Driven** | Computed directly from individual model contributions ($w_j \times z_j > 0$) mapping weights to plain-English factors and directions. |
| **Customer Groups** | 📐 **Rule-Based** | Cutoffs using the 35% risk threshold and dataset median monthly charges ($70.35):<br>• *Save first*: Risk ≥ 35% & Bill > $70.35<br>• *Worth a call*: Risk ≥ 35% & Bill ≤ $70.35<br>• *Watch*: Risk 20% to 35%<br>• *Safe*: Risk < 20% |
| **Retention Offers** | 📐 **Rule-Based** | Deterministic business rules:<br>• Month-to-month -> Offer a 1-year contract<br>• Electronic check -> Offer auto-pay<br>• No tech support -> Offer free tech support<br>• Standard -> Loyalty check-in |
| **Campaign Targeting** | 📐 **Rule-Based** | Sorts customer population by model churn risk descending and allocates budget to contact the highest-risk accounts first. |

---

## 🔄 The 6 Customer Journey Steps

Every customer record in RetainPulse tells their retention story across 6 clear steps:

1. **Data** ("Who is this customer?"): Profile facts (tenure, contract, services, monthly bill) plus 3 engineered features (`addon_services_count`, `avg_monthly_charges`, `is_new_customer`).
2. **Model** ("What looked at them?"): Evaluated ML model. Scored out-of-fold so the model never saw the customer during training (new customers use the final model).
3. **Risk Score** ("How likely are they to leave?"): Predicted churn % vs. the 35% cutoff, risk group, and rank (e.g., `#212 of 7,043 riskiest`).
4. **Reasons** ("Why are they at risk?"): Top 3 model-computed risk reasons with plain-English explanations.
5. **Offer** ("What should we do?"): Recommended retention action and the exact trigger rule. Status reflects `Not yet applied` or `Applied` (persisted in SQLite).
6. **Campaign** ("Is it worth contacting them?"): Default campaign inclusion (top 1,000 riskiest), annual revenue at stake ($monthly × 12), and cost to contact ($10).

---

## 📋 The 5 Pages (Strict Order)

1. **`01` — Overview**: Executive summary with 4 metric cards, 4 customer groups with one-click filtering, and the retention impact equation.
2. **`02` — Customers**: Full list of 7,043 customer accounts with step chips in headers, server-side pagination, and clickable rows opening the 6-step Journey drawer.
3. **`03` — Add Customer**: Onboarding form with 3 demo presets, 300ms debounced live journey preview, sticky Save bar, Save Customer, and Clear form.
4. **`04` — Why They Leave**: Overall model drivers with direction, impact bars, transparency card, model comparison table, and held-out test confusion matrix.
5. **`05` — Campaign Planner**: Dynamic budget and save rate sliders, live calculations, riskiest vs. random comparison card, and Reset to defaults.

---

## 🎨 Dual Theme System (Light / Dark)

- Supports high-contrast dark and light modes with WCAG AA compliance (contrast ratio ≥ 4.5:1).
- Instant switching with no page reload.
- Persists user preference automatically via `localStorage` across refreshes.

---

## 🚀 Running the Project

Run these from the project's top folder. You need Python 3.12 and Node.js 22.

### 1. Backend (FastAPI + SQLite)
```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt

# Optional: retrain the models and reseed the SQLite database
python backend/src/seed_database.py

# Run all tests (145 passed)
pytest backend/tests/ -v

uvicorn backend.main:app --port 8000 --reload
```

### 2. Frontend (Next.js 16), in a second terminal
```bash
cd frontend
npm install
npm run dev
```

Optional checks: `npm run typecheck`, `npm run lint`, `npm run build`.

Open `http://localhost:3000` in your browser.
