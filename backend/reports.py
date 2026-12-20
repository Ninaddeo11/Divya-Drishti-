"""CSV, GeoJSON and PDF exports shared by the sample corridors and planned routes."""

import io, csv, json
from fastapi import Response
from reportlab.pdfgen.canvas import Canvas
from backend.service import geo


def as_geojson(rows):
    return geo(rows)


def as_csv(rows):
    s = io.StringIO()
    if rows:
        w = csv.DictWriter(s, fieldnames=list(rows[0]))
        w.writeheader()
        for x in rows:
            w.writerow(
                {
                    k: json.dumps(v)
                    if isinstance(v, (dict, list))
                    else (
                        "'" + v
                        if isinstance(v, str) and v.startswith(("=", "+", "-", "@"))
                        else v
                    )
                    for k, v in x.items()
                }
            )
    return Response(s.getvalue(), media_type="text/csv")


def as_pdf(rows, title="Divya Drishti   /   Synthetic scenarios   /   DD-1"):
    s = io.BytesIO()
    c = Canvas(s)
    if not rows:
        c.setFont("Helvetica-Bold", 15)
        c.drawString(32, 800, title)
        c.setFont("Helvetica", 10)
        c.drawString(32, 775, "No segments match this filter.")
    for i, x in enumerate(rows):
        if i % 22 == 0:
            if i:
                c.showPage()
            c.setFont("Helvetica-Bold", 15)
            c.drawString(32, 800, title)
            c.setFont("Helvetica", 10)
            c.drawString(
                32,
                775,
                "Segment    Radius (m)    Dry / Wet (km/h)    Score    Band    ML proxy    |    Preliminary review",
            )
        y = 747 - i % 22 * 32
        ml = (x.get("prediction") or {}).get("label", "n/a")
        c.drawString(
            32,
            y,
            f"{x['id']}    {x['radius']}    {x['dry']} / {x['wet']}    {x['score']}    {x['band']}    {ml}",
        )
        c.drawString(50, y - 12, x["actions"][0])
    c.save()
    return Response(s.getvalue(), media_type="application/pdf")
