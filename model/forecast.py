"""
LA-Прогноз: демонстрационный расчёт прогноза учебных достижений
для 150 студентов ОП «Информатика» (подготовка педагогов информатики).

Что делает скрипт:
1. Генерирует обезличенные ДЕМО-данные:
   - история: 300 студентов двух прошлых потоков с известными итоговыми оценками;
   - текущий семестр: 150 студентов (6 групп), данные на 8-й неделе (после РК1).
2. Обучает модель (гребневая регрессия) на истории и проверяет её 5-кратной
   кросс-валидацией; сравнивает с базовым уровнем «итог = балл РК1».
3. Прогнозирует итоговую оценку (0–100) по каждой дисциплине и вероятность
   FX/F (< 50 баллов), считает уровень риска студента.
4. Объясняет прогноз (вклад факторов, для линейной модели = SHAP)
   и формирует рекомендации по правилам «сигнал → мера».

Шкала оценок РК: A 95–100, A- 90–94, B+ 85–89, B 80–84, B- 75–79,
C+ 70–74, C 65–69, C- 60–64, D+ 55–59, D 50–54, FX 25–49, F 0–24.
Итоговая оценка = 0,6 · РД + 0,4 · Э, где РД = (РК1 + РК2) / 2.

Запуск:  python3 model/forecast.py      (нужен только numpy)
"""
import csv
import json
import math
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
RES = ROOT / "model" / "results"
DATA.mkdir(exist_ok=True)
RES.mkdir(parents=True, exist_ok=True)

rng = np.random.default_rng(2026)

DISCIPLINES = {
    1: ["Основы программирования (Python)", "Математика для информатиков",
        "Информационно-коммуникационные технологии", "Дискретная математика",
        "Введение в педагогическую профессию"],
    2: ["Алгоритмы и структуры данных", "Объектно-ориентированное программирование",
        "Архитектура компьютера", "Педагогика", "Психология"],
    3: ["Методика обучения информатике", "Базы данных", "Компьютерные сети",
        "Веб-программирование", "Цифровые образовательные ресурсы"],
}
DIFFICULTY = {  # относительная сложность дисциплины (больше = сложнее)
    "Основы программирования (Python)": 0.35, "Математика для информатиков": 0.45,
    "Информационно-коммуникационные технологии": -0.35, "Дискретная математика": 0.4,
    "Введение в педагогическую профессию": -0.45,
    "Алгоритмы и структуры данных": 0.5, "Объектно-ориентированное программирование": 0.35,
    "Архитектура компьютера": 0.15, "Педагогика": -0.4, "Психология": -0.3,
    "Методика обучения информатике": -0.1, "Базы данных": 0.25, "Компьютерные сети": 0.3,
    "Веб-программирование": 0.1, "Цифровые образовательные ресурсы": -0.35,
}
GROUPS = {"ИНФ-101": 1, "ИНФ-102": 1, "ИНФ-201": 2, "ИНФ-202": 2, "ИНФ-301": 3, "ИНФ-302": 3}

FEATURES = ["rk1", "attendance", "tasks_on_time", "lms_hours", "quiz_avg", "gpa_prev", "ent"]
FEATURE_RU = {
    "rk1": "Балл РК1", "attendance": "Посещаемость", "tasks_on_time": "Задания в срок",
    "lms_hours": "Время в LMS", "quiz_avg": "Тесты в LMS", "gpa_prev": "GPA прошлых семестров",
    "ent": "Балл ЕНТ", "first_year": "Первый курс",
}

SURNAMES_M = ["Ахметов", "Серикбаев", "Иванов", "Нурланов", "Жумабеков", "Ким", "Омаров", "Петров",
              "Касымов", "Абдрахманов", "Тулегенов", "Смирнов", "Бекмуханов", "Садыков", "Ермеков",
              "Кузнецов", "Мухамедиев", "Исаев", "Байжанов", "Оспанов"]
SURNAMES_F = ["Ахметова", "Серикбаева", "Иванова", "Нурланова", "Жумабекова", "Ким", "Омарова",
              "Петрова", "Касымова", "Абдрахманова", "Тулегенова", "Смирнова", "Бекмуханова",
              "Садыкова", "Ермекова", "Кузнецова", "Мухамедиева", "Исаева", "Байжанова", "Оспанова"]
NAMES_M = ["Ерлан", "Нурлан", "Даниил", "Арман", "Тимур", "Алихан", "Дамир", "Санжар", "Максим",
           "Ержан", "Бауыржан", "Артём", "Айдос", "Руслан", "Мирас"]
NAMES_F = ["Айгерим", "Дана", "Анна", "Алия", "Мадина", "Камила", "Асель", "Жанна", "Дарина",
           "Томирис", "Аружан", "Виктория", "Динара", "Сабина", "Аяулым"]


def letter(score):
    for lo, l in [(95, "A"), (90, "A-"), (85, "B+"), (80, "B"), (75, "B-"), (70, "C+"), (65, "C"),
                  (60, "C-"), (55, "D+"), (50, "D"), (25, "FX")]:
        if score >= lo:
            return l
    return "F"


def gen_students(n, course_of, with_outcome):
    """Генерирует студентов и записи «студент × дисциплина»."""
    students, records = [], []
    for i in range(n):
        course = course_of(i)
        ability = rng.normal()
        engage = 0.45 * ability + math.sqrt(1 - 0.45 ** 2) * rng.normal()
        late_drift = rng.normal(0, 0.85)  # изменение вовлечённости во 2-й половине семестра
        ent = float(np.clip(round(98 + 14 * ability + rng.normal(0, 8)), 75, 140))
        gpa = None if course == 1 else float(np.clip(round(2.85 + 0.55 * ability + 0.25 * engage + rng.normal(0, 0.22), 2), 1.0, 4.0))
        st = {"course": course, "ability": ability, "engage": engage, "ent": ent, "gpa_prev": gpa}
        students.append(st)
        for d in DISCIPLINES[course]:
            dif = DIFFICULTY[d]
            e = engage + rng.normal(0, 0.35)
            att = float(np.clip(round(86 + 9 * e + rng.normal(0, 6)), 25, 100))
            tasks = float(np.clip(round(76 + 13 * e + 4 * ability + rng.normal(0, 10)), 0, 100))
            lms = float(np.clip(round(11 * math.exp(0.38 * e + rng.normal(0, 0.25)), 1), 0.5, 40))
            quiz = float(np.clip(round(71 + 10 * ability + 4 * e - 7 * dif + rng.normal(0, 8)), 5, 100))
            rk1 = float(np.clip(round(78 + 11 * ability + 6 * e - 8 * dif + rng.normal(0, 7)), 0, 100))
            rec = {"student": i, "discipline": d, "rk1": rk1, "attendance": att, "tasks_on_time": tasks,
                   "lms_hours": lms, "quiz_avg": quiz, "gpa_prev": gpa, "ent": ent, "first_year": int(course == 1)}
            if with_outcome:
                e2 = e + late_drift
                rk2 = float(np.clip(round(0.5 * rk1 + 0.5 * (79 + 10 * ability + 9 * e2 - 8 * dif) + rng.normal(0, 9)), 0, 100))
                exam = float(np.clip(round(76 + 10 * ability + 7 * e2 - 9 * dif + 0.15 * (quiz - 70) + rng.normal(0, 14)), 0, 100))
                rd = (rk1 + rk2) / 2
                rec.update(rk2=rk2, exam=exam, final=round(0.6 * rd + 0.4 * exam, 1))
            records.append(rec)
    return students, records


def design_matrix(records, stats=None):
    X = []
    for r in records:
        gpa = r["gpa_prev"] if r["gpa_prev"] is not None else np.nan
        X.append([r["rk1"], r["attendance"], r["tasks_on_time"], math.log1p(r["lms_hours"]),
                  r["quiz_avg"], gpa, r["ent"], r["first_year"]])
    X = np.array(X, dtype=float)
    if stats is None:
        mu = np.nanmean(X, axis=0)
        sd = np.nanstd(X, axis=0)
        sd[sd == 0] = 1
        stats = (mu, sd)
    mu, sd = stats
    X = np.where(np.isnan(X), mu, X)  # пропуск GPA у 1 курса → среднее + флаг first_year
    return (X - mu) / sd, stats


def ridge_fit(Z, y, lam=3.0):
    A = np.c_[np.ones(len(Z)), Z]
    I = np.eye(A.shape[1]); I[0, 0] = 0
    return np.linalg.solve(A.T @ A + lam * I, A.T @ y)


def ridge_predict(w, Z):
    return w[0] + Z @ w[1:]


def norm_cdf(x):
    return 0.5 * (1 + np.vectorize(math.erf)(x / math.sqrt(2)))


def auc(y, s):
    order = np.argsort(s)
    ranks = np.empty(len(s)); ranks[order] = np.arange(1, len(s) + 1)
    pos = y == 1
    n1, n0 = pos.sum(), (~pos).sum()
    return float((ranks[pos].sum() - n1 * (n1 + 1) / 2) / (n1 * n0))


def cls_metrics(y, p, thr):
    pred = (p >= thr).astype(int)
    tp = int(((pred == 1) & (y == 1)).sum()); fp = int(((pred == 1) & (y == 0)).sum())
    fn = int(((pred == 0) & (y == 1)).sum()); tn = int(((pred == 0) & (y == 0)).sum())
    prec = tp / (tp + fp) if tp + fp else 0.0
    rec = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
    return {"tp": tp, "fp": fp, "fn": fn, "tn": tn, "precision": prec, "recall": rec, "f1": f1,
            "accuracy": (tp + tn) / len(y)}


# ---------------------------------------------------------------- 1. Данные
hist_students, hist = gen_students(300, lambda i: [1, 2, 3][i % 3], with_outcome=True)
group_names = list(GROUPS)
cur_students, cur = gen_students(150, lambda i: GROUPS[group_names[i // 25]], with_outcome=False)

used = set()
for i, st in enumerate(cur_students):
    while True:
        if rng.random() < 0.5:
            name = f"{rng.choice(SURNAMES_M)} {rng.choice(NAMES_M)}"
        else:
            name = f"{rng.choice(SURNAMES_F)} {rng.choice(NAMES_F)}"
        if name not in used:
            used.add(name); break
    st.update(id=f"S{i + 1:03d}", name=name, group=group_names[i // 25])

# ---------------------------------------------------------------- 2. Обучение и проверка
y_hist = np.array([r["final"] for r in hist])
fail_hist = (y_hist < 50).astype(int)
idx = rng.permutation(len(hist)) // 1
student_of = np.array([r["student"] for r in hist])
folds = rng.permutation(300) % 5  # фолды по студентам (без утечки между записями одного студента)
oof = np.zeros(len(hist)); oof_sigma = []
for k in range(5):
    tr = folds[student_of] != k; te = ~tr
    tr_recs = [r for r, m in zip(hist, tr) if m]; te_recs = [r for r, m in zip(hist, te) if m]
    Ztr, st_ = design_matrix(tr_recs); Zte, _ = design_matrix(te_recs, st_)
    w = ridge_fit(Ztr, y_hist[tr])
    oof[te] = ridge_predict(w, Zte)
    oof_sigma.append(np.std(y_hist[tr] - ridge_predict(w, Ztr)))
sigma = float(np.mean(oof_sigma))
p_oof = norm_cdf((50 - oof) / sigma)
baseline = np.array([r["rk1"] for r in hist])

THR = 0.25  # порог «сигнала»: важнее не пропустить студента (высокий Recall)
metrics = {
    "train_students": 300, "train_records": len(hist),
    "fail_rate_hist": float(fail_hist.mean()),
    "model": {
        "MAE": float(np.mean(np.abs(oof - y_hist))),
        "RMSE": float(np.sqrt(np.mean((oof - y_hist) ** 2))),
        "R2": float(1 - np.sum((oof - y_hist) ** 2) / np.sum((y_hist - y_hist.mean()) ** 2)),
        "ROC_AUC": auc(fail_hist, p_oof), **cls_metrics(fail_hist, p_oof, THR),
    },
    "baseline_rk1": {
        "MAE": float(np.mean(np.abs(baseline - y_hist))),
        "RMSE": float(np.sqrt(np.mean((baseline - y_hist) ** 2))),
        "R2": float(1 - np.sum((baseline - y_hist) ** 2) / np.sum((y_hist - y_hist.mean()) ** 2)),
        "ROC_AUC": auc(fail_hist, -baseline), **cls_metrics(fail_hist, (baseline < 50).astype(float), 0.5),
    },
    "threshold": THR, "sigma": sigma,
}

Z_all, stats = design_matrix(hist)
w = ridge_fit(Z_all, y_hist)
feat_names = FEATURES + ["first_year"]
mu, sd = stats
importance = {f: float(abs(w[1 + j])) for j, f in enumerate(feat_names)}

# ---------------------------------------------------------------- 3. Прогноз для 150 студентов
Zc, _ = design_matrix(cur, stats)
pred = np.clip(ridge_predict(w, Zc), 0, 100)
p_fail = norm_cdf((50 - pred) / sigma)
contrib = Zc * w[1:]  # вклад признаков в баллах (SHAP для линейной модели)

RULES = [  # (условие, сигнал, мера, ответственный, срок)
    (lambda s: s["risk"] >= 0.5, "Риск FX/F ≥ 50%", "Встреча с эдвайзером, индивидуальный план поддержки", "Эдвайзер", "3 дня"),
    (lambda s: s["attendance"] < 75, "Посещаемость < 75%", "Беседа о посещаемости, уведомление студенту", "Эдвайзер", "1 неделя"),
    (lambda s: s["tasks_on_time"] < 65, "Задания в срок < 65%", "Индивидуальный график сдачи, напоминания в LMS", "Преподаватель", "1 неделя"),
    (lambda s: s["min_rk1"] < 50, "РК1 < 50 баллов", "Консультация по темам РК1, дополнительное задание", "Преподаватель", "2 недели"),
    (lambda s: s["lms_hours"] < 7, "Время в LMS < 7 ч", "Подборка материалов и онлайн-тренажёр в LMS", "Система", "сразу"),
    (lambda s: s["quiz_avg"] < 60, "Тесты LMS < 60", "Тренировочные тесты по слабым темам", "Система", "сразу"),
]


def what_if(recs_idx):
    """Ожидаемый прогноз, если студент выполнит меры (посещаемость ≥ 90%, задания ≥ 90%, LMS ≥ 10 ч)."""
    recs = []
    for j in recs_idx:
        r = dict(cur[j])
        r["attendance"] = max(r["attendance"], 90); r["tasks_on_time"] = max(r["tasks_on_time"], 90)
        r["lms_hours"] = max(r["lms_hours"], 10)
        recs.append(r)
    Z, _ = design_matrix(recs, stats)
    pr = np.clip(ridge_predict(w, Z), 0, 100)
    pf = norm_cdf((50 - pr) / sigma)
    return float(pr.mean()), float(1 - np.prod(1 - pf))


out_students = []
for i, st in enumerate(cur_students):
    ids = [j for j, r in enumerate(cur) if r["student"] == i]
    risk = float(1 - np.prod(1 - p_fail[ids]))
    level = "Высокий" if risk >= 0.5 else ("Средний" if risk >= 0.2 else "Низкий")
    s = {
        "id": st["id"], "name": st["name"], "group": st["group"], "course": st["course"],
        "ent": st["ent"], "gpa_prev": st["gpa_prev"],
        "rk1_avg": float(np.mean([cur[j]["rk1"] for j in ids])),
        "min_rk1": float(min(cur[j]["rk1"] for j in ids)),
        "attendance": float(np.mean([cur[j]["attendance"] for j in ids])),
        "tasks_on_time": float(np.mean([cur[j]["tasks_on_time"] for j in ids])),
        "lms_hours": float(np.mean([cur[j]["lms_hours"] for j in ids])),
        "quiz_avg": float(np.mean([cur[j]["quiz_avg"] for j in ids])),
        "forecast": float(pred[ids].mean()), "risk": risk, "level": level,
        "disciplines": [{"name": cur[j]["discipline"], "rk1": cur[j]["rk1"], "attendance": cur[j]["attendance"],
                         "tasks_on_time": cur[j]["tasks_on_time"], "lms_hours": cur[j]["lms_hours"], "quiz_avg": cur[j]["quiz_avg"], "forecast": float(pred[j]),
                         "letter": letter(pred[j]), "p_fail": float(p_fail[j])} for j in ids],
        "factors": {feat_names[k]: float(contrib[ids, k].mean()) for k in range(len(feat_names))},
    }
    s["measures"] = [{"signal": sig, "measure": m, "who": who, "term": t} for cond, sig, m, who, t in RULES if cond(s)]
    s["whatif_forecast"], s["whatif_risk"] = what_if(ids)
    # недельная динамика текущего балла (1–8 недели) для графика в карточке
    base = s["rk1_avg"]; slope = rng.normal(-0.6 if level == "Высокий" else 0.2, 0.5)
    s["weekly"] = [float(np.clip(round(base + slope * (wk - 4.5) + rng.normal(0, 2.5), 1), 0, 100)) for wk in range(1, 9)]
    out_students.append(s)

# ---------------------------------------------------------------- 4. Сохранение
with open(DATA / "history_300_students.csv", "w", newline="", encoding="utf-8-sig") as f:
    wr = csv.writer(f, delimiter=";")
    wr.writerow(["student", "course", "discipline", "rk1", "attendance", "tasks_on_time", "lms_hours",
                 "quiz_avg", "gpa_prev", "ent", "rk2", "exam", "final", "letter"])
    for r in hist:
        wr.writerow([f"H{r['student'] + 1:03d}", 1 if r["first_year"] else hist_students[r["student"]]["course"],
                     r["discipline"], r["rk1"], r["attendance"], r["tasks_on_time"], r["lms_hours"], r["quiz_avg"],
                     r["gpa_prev"] if r["gpa_prev"] is not None else "", r["ent"], r["rk2"], r["exam"], r["final"],
                     letter(r["final"])])

with open(DATA / "current_150_students_week8.csv", "w", newline="", encoding="utf-8-sig") as f:
    wr = csv.writer(f, delimiter=";")
    wr.writerow(["id", "name", "group", "course", "discipline", "rk1", "attendance", "tasks_on_time",
                 "lms_hours", "quiz_avg", "gpa_prev", "ent"])
    for r in cur:
        st = cur_students[r["student"]]
        wr.writerow([st["id"], st["name"], st["group"], st["course"], r["discipline"], r["rk1"], r["attendance"],
                     r["tasks_on_time"], r["lms_hours"], r["quiz_avg"],
                     r["gpa_prev"] if r["gpa_prev"] is not None else "", r["ent"]])

with open(RES / "forecast_150.csv", "w", newline="", encoding="utf-8-sig") as f:
    wr = csv.writer(f, delimiter=";")
    wr.writerow(["id", "name", "group", "course", "forecast_avg", "risk_fx_f", "level", "main_negative_factor", "measures"])
    for s in sorted(out_students, key=lambda s: -s["risk"]):
        neg = min(s["factors"].items(), key=lambda kv: kv[1])
        wr.writerow([s["id"], s["name"], s["group"], s["course"], round(s["forecast"], 1), round(s["risk"], 3),
                     s["level"], FEATURE_RU[neg[0]], " | ".join(m["measure"] for m in s["measures"])])

levels = {l: sum(1 for s in out_students if s["level"] == l) for l in ["Высокий", "Средний", "Низкий"]}
groups = []
for g in group_names:
    ss = [s for s in out_students if s["group"] == g]
    groups.append({"group": g, "n": len(ss), "forecast": float(np.mean([s["forecast"] for s in ss])),
                   "high": sum(s["level"] == "Высокий" for s in ss), "mid": sum(s["level"] == "Средний" for s in ss),
                   "attendance": float(np.mean([s["attendance"] for s in ss]))})
ui = {"levels": levels, "n": len(out_students), "groups": groups, "metrics": metrics,
      "importance": importance, "students": out_students,
      "records_current": len(cur), "forecast_mean": float(np.mean([s["forecast"] for s in out_students])),
      "disciplines_fail_pred": int((pred < 50).sum())}
(RES / "ui_data.json").write_text(json.dumps(ui, ensure_ascii=False, indent=1), encoding="utf-8")
(RES / "model.json").write_text(json.dumps({  # параметры модели для пересчёта на сайте
    "features": feat_names, "lms_log1p": True, "intercept": float(w[0]), "weights": [float(x) for x in w[1:]],
    "mu": [float(x) for x in mu], "sd": [float(x) for x in sd], "sigma": sigma, "threshold_fail": 50,
}, ensure_ascii=False, indent=1), encoding="utf-8")
(RES / "metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=1), encoding="utf-8")

m, b = metrics["model"], metrics["baseline_rk1"]
print(f"Уровни риска: {levels} (всего {len(out_students)})")
print(f"Модель:  MAE={m['MAE']:.2f} RMSE={m['RMSE']:.2f} R2={m['R2']:.3f} AUC={m['ROC_AUC']:.3f} "
      f"Recall={m['recall']:.2f} Precision={m['precision']:.2f} F1={m['f1']:.2f}")
print(f"Базовая: MAE={b['MAE']:.2f} RMSE={b['RMSE']:.2f} R2={b['R2']:.3f} AUC={b['ROC_AUC']:.3f} Recall={b['recall']:.2f}")
print(f"Доля FX/F в истории: {metrics['fail_rate_hist']:.1%};  средний прогноз: {ui['forecast_mean']:.1f}")
for g in groups:
    print(g)
