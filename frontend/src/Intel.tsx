import React from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

export function Intel({ model, table }) {
  const data =
    model &&
    Object.entries(model.importance)
      .sort((a: any, b: any) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, value]: any) => ({ name, value: +value.toFixed(3) }));
  return (
    <section className="panel">
      <label>DD-1 / Synthetic holdout</label>
      <h2>XGBoost proxy-risk model</h2>
      {model ? (
        <>
          <div className="pair">
            <div>Accuracy<strong>{(model.report.accuracy * 100).toFixed(1)}%</strong></div>
            <div>Macro F1<strong>{model.report["macro avg"]["f1-score"].toFixed(3)}</strong></div>
          </div>
          <p>960 synthetic test cases. Labels are generated from the rule-based score, so these figures show agreement with that score, not measured crash probabilities.</p>
          <hr />
          <label>Global feature importance · gain · top 10</label>
          <div style={{ width: "100%", height: 360 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={data} margin={{ left: 0, right: 16, top: 8, bottom: 0 }}>
                <CartesianGrid horizontal={false} stroke="#4a3430" strokeDasharray="2 4" />
                <XAxis type="number" stroke="#bca383" tick={{ fill: "#bca383", fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={130} stroke="#d9c4a4" tick={{ fill: "#d9c4a4", fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: "#ffb52e14" }}
                  contentStyle={{ background: "#261b1a", border: "1px solid #4a3430", borderRadius: 12, color: "#fff4df" }}
                  labelStyle={{ color: "#ffb52e" }}
                  itemStyle={{ color: "#fff4df" }}
                />
                <Bar dataKey="value" name="Gain" fill="#ffb52e" radius={[0, 4, 4, 0]} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      ) : (
        <p aria-busy="true">Loading model…</p>
      )}
      {table}
    </section>
  );
}
