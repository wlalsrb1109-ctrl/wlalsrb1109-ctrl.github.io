#!/usr/bin/env python3
"""Render the Open Graph image at 1200x630.

    python3 meeting-cost-calculator/tools/generate_og.py

The card is drawn from HTML so the type is the same type the page uses; the
screenshot goes to assets/img/og-meeting-meter.png.
"""
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HERE, "assets", "img", "og-meeting-meter.png")

CARD = """<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; }
  body {
    width: 1200px; height: 630px; background: #f7f6f2; color: #111827;
    font-family: "Liberation Sans", Arial, "Helvetica Neue", Helvetica, sans-serif;
    padding: 58px 70px 50px; display: grid; grid-template-columns: 1.12fr 0.88fr; gap: 44px; align-items: center;
    border-top: 10px solid #111827;
  }
  .brand { display: flex; align-items: center; gap: 12px; font-size: 20px; font-weight: 650; letter-spacing: -0.01em; }
  .mark {
    width: 42px; height: 42px; border-radius: 10px; background: #111827; color: #f7f6f2;
    display: grid; place-items: center; font-size: 15px; font-weight: 700; letter-spacing: .02em;
  }
  h1 { font-size: 50px; line-height: 1.06; letter-spacing: -0.032em; font-weight: 680; margin-top: 26px; }
  h1 em { font-style: normal; box-shadow: inset 0 -0.3em 0 #e6f4ec; }
  p { font-size: 19px; line-height: 1.45; color: #4b5563; margin-top: 18px; max-width: 30ch; }
  .tags { display: flex; gap: 10px; margin-top: 26px; font-size: 14px; color: #6b7280; }
  .tags span { border: 1px solid #d3cec0; border-radius: 999px; padding: 6px 13px; background: #fff; }
  .meter { background: #111827; border-radius: 18px; padding: 26px 28px 22px; color: #f3f1ea; }
  .lab { font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: #a9a498; font-weight: 700; }
  .cost { font-family: "DejaVu Sans Mono", monospace; font-size: 54px; font-weight: 700; letter-spacing: -0.04em; line-height: 1.05; margin-top: 8px; }
  .sub { font-size: 13px; color: #d1ccc0; margin-top: 6px; }
  .clockrow { display: flex; align-items: baseline; gap: 8px; margin-top: 20px; padding-top: 14px; border-top: 1px solid #2b3441; }
  .clock { font-family: "DejaVu Sans Mono", monospace; font-size: 20px; font-weight: 700; }
  .of { font-size: 12px; color: #8d887c; }
  .rail { display: flex; height: 14px; border-radius: 4px; overflow: hidden; margin-top: 12px; background: #232c3a; }
  .rail i { display: block; height: 100%; }
  .scale { display: flex; justify-content: space-between; font-family: "DejaVu Sans Mono", monospace; font-size: 10px; color: #7b776c; margin-top: 5px; }
  .rows { margin-top: 16px; font-size: 13px; color: #d8d4c9; }
  .row { display: flex; padding: 6px 0; border-bottom: 1px solid #2b3441; }
  .row:last-child { border-bottom: 0; }
  .row b { margin-left: auto; font-weight: 650; color: #f3f1ea; }
  .foot { margin-top: 16px; font-size: 11px; color: #8d887c; }
</style></head>
<body>
  <div>
    <div class="brand"><span class="mark">MM</span> Meeting Meter</div>
    <h1>Every minute in this room has a <em>price</em>.</h1>
    <p>People × blended rate × overhead, minute by minute, against a time-boxed agenda.</p>
    <div class="tags"><span>Free</span><span>No upload</span><span>Printable minutes</span></div>
  </div>
  <div class="meter">
    <div class="lab">Cost so far</div>
    <div class="cost">$446.40</div>
    <div class="sub">$11.16 a minute × 40 min elapsed</div>
    <div class="clockrow"><span class="clock">40:00</span><span class="of">of 60 min booked</span></div>
    <div class="rail">
      <i style="width:25%;background:#cbd5e1"></i>
      <i style="width:25%;background:#6ee7b7"></i>
      <i style="width:33.3%;background:#f2c879"></i>
      <i style="width:16.7%;background:#9fbfe0"></i>
    </div>
    <div class="scale"><span>0:00</span><span>60:00</span></div>
    <div class="rows">
      <div class="row"><span>Per minute</span><b>$11.16</b></div>
      <div class="row"><span>Person-hours spent</span><b>5.33 h</b></div>
      <div class="row"><span>A year, every week</span><b>$23,213</b></div>
    </div>
    <div class="foot">Computed in your browser · wlalsrb1109-ctrl.github.io/meeting-cost-calculator</div>
  </div>
</body></html>
"""


def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with sync_playwright() as p:
        browser = _harness.launch(p)
        page = browser.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
        page.set_content(CARD, wait_until="load")
        page.wait_for_timeout(200)
        page.screenshot(path=OUT, clip={"x": 0, "y": 0, "width": 1200, "height": 630})
        browser.close()
    print("wrote", OUT, os.path.getsize(OUT), "bytes")


if __name__ == "__main__":
    main()
