"""Compare the in-app detectors on frames of the bundled dashcam clip.

Reference labels come from YOLO11x (conf >= 0.5), a much larger model; this is a
side-by-side agreement test, not a human-labelled accuracy figure, and the YOLO-family
reference favours YOLO models. Results: ml/outputs/detector_benchmark.json.

Requirements (separate environment, Python 3.12): torch (CPU), ultralytics.
EfficientDet results come from the browser (MediaPipe Tasks, same .tflite files) as
effdet.json, because MediaPipe's native Python library can be blocked by Windows policy.

Usage: python scripts/benchmark_detectors.py <work_dir> <unused>
  work_dir/frames2/h*.png  frames (960x540)
  work_dir/yolo/yolo11{n,s}.pt
  work_dir/effdet.json     {"road": [...], "detail": [...]} per-frame [name,x1,y1,x2,y2]
"""
import sys, glob, numpy as np, json
from ultralytics import YOLO
S=sys.argv[1]; V=sys.argv[2]
ROAD={"person","bicycle","car","motorcycle","bus","truck","traffic light","stop sign","dog","cow","horse","sheep"}
VEH={"car","truck","bus"}  # car/truck/bus confusions count as the same vehicle
frames=sorted(glob.glob(S+"/frames2/h*.png"))
def norm(n): return "vehicle" if n in VEH else n
def yolo_run(path, conf, model):
    out=[]
    for f in frames:
        r=model(f, conf=conf, verbose=False, imgsz=640)[0]
        out.append([(norm(r.names[int(c)]),*b) for c,b in zip(r.boxes.cls.tolist(), r.boxes.xyxy.tolist()) if r.names[int(c)] in ROAD])
    return out
ref=yolo_run(None,0.5,YOLO(S+"/yolo/yolo11x.pt") if False else YOLO("yolo11x.pt"))
def iou(a,b):
    x1,y1=max(a[0],b[0]),max(a[1],b[1]); x2,y2=min(a[2],b[2]),min(a[3],b[3])
    i=max(0,x2-x1)*max(0,y2-y1); u=(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-i
    return i/u if u>0 else 0
def score(pred, min_h=0):
    tp=fp=fn=0
    for P,R in zip(pred,ref):
        R=[r for r in R if r[4]-r[2]>=min_h]; P=[p for p in P if p[4]-p[2]>=min_h]
        used=set()
        for p in P:
            m=max(((iou(p[1:],r[1:]),j) for j,r in enumerate(R) if r[0]==p[0] and j not in used), default=(0,-1))
            if m[0]>=0.5: tp+=1; used.add(m[1])
            else: fp+=1
        fn+=len(R)-len(used)
    P=tp/(tp+fp) if tp+fp else 0; Rc=tp/(tp+fn) if tp+fn else 0
    return dict(precision=round(P,3),recall=round(Rc,3),f1=round(2*P*Rc/(P+Rc),3) if P+Rc else 0,tp=tp,fp=fp,fn=fn)
res={}
for n in ("yolo11n","yolo11s"):
    pred=yolo_run(None,0.30,YOLO(S+f"/yolo/{n}.pt")); res[n]={"all":score(pred),"near (h>=40px)":score(pred,40)}
import os
ed=json.load(open(S+"/effdet.json"))
for n,f in (("efficientdet_lite0","road"),("efficientdet_lite2","detail")):
    pred=[[(norm(d[0]),d[1],d[2],d[3],d[4]) for d in fr if d[0] in ROAD] for fr in ed[f]]
    res[n]={"all":score(pred),"near (h>=40px)":score(pred,40)}
print("reference objects:",sum(len(r) for r in ref),"in",len(frames),"frames")
print(json.dumps(res,indent=1))
