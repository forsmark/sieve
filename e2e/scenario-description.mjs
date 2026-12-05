// Scenario 3: the description keeps its place (OpenSpec change description-keeps-place, task 2.1).
// The detail view is scrolled down, then the description opens and closes. The heading must stay where it was.
// Mouse and touch events go to the heading where it is: the driver's click scrolls the element to the center first.
import { assert, sleep, until } from './driver.mjs';

const HEADING = `[...document.querySelectorAll('button[aria-expanded]')].find((b) => b.textContent.includes('Description'))`;
/** The heading and the first line of the description, measured from the top of the element that scrolls the detail view. */
const PLACE = `(() => {
  const button = ${HEADING};
  if (!button) return null;
  let scroller = button.parentElement;
  while (scroller && getComputedStyle(scroller).overflowY !== 'auto') scroller = scroller.parentElement;
  const view = scroller.getBoundingClientRect();
  const bodyId = button.getAttribute('aria-controls');
  const body = bodyId ? document.getElementById(bodyId) : null;
  return {
    expanded: button.getAttribute('aria-expanded') === 'true',
    heading: Math.round(button.getBoundingClientRect().top - view.top),
    body: body ? Math.round(body.getBoundingClientRect().top - view.top) : null,
    height: Math.round(view.height),
  };
})()`;

export async function runDescription({ page, api, t, base }) {
  t.section('Scenario 3: the description keeps its place');

  const { items } = await api.get('/api/postings?status=all&limit=50');
  const posting = items.find((i) => i.title);

  const activate = async (touch) => {
    const p = await page.evaluate(`(() => { const r = (${HEADING}).getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2 }; })()`);
    if (touch) {
      await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] });
      await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      const at = { x: p.x, y: p.y, button: 'left', clickCount: 1 };
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
      await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at });
      await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at });
    }
  };

  // The description starts expanded from 640px and collapsed below (OpenSpec change description-collapsed-on-phone).
  const sizes = [
    { name: '1440x900', touch: false, startsOpen: true },
    { name: '390x844 touch screen', touch: true, width: 390, height: 844, startsOpen: false },
  ];
  for (const size of sizes) {
    if (size.touch) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: 3, mobile: true });
      await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    }
    let before;
    const start = size.startsOpen ? 'expanded' : 'collapsed';
    const setup = `setup (${size.name}): the description starts ${start}, and the detail view is scrolled down, with the collapsed description 200px below its top`;
    const ready = await t.check(setup, async () => {
      await page.goto(`${base}/jobs?id=${posting.id}`);
      await page.waitFor(`!!${HEADING}`, { message: 'the heading of the description' });
      // The tiles fade in one after the other. Wait until nothing moves.
      const settle = async () => {
        let last;
        await until(
          async () => {
            const now = JSON.stringify(await page.evaluate(PLACE));
            const still = now === last;
            last = now;
            return still;
          },
          { timeout: 5000, interval: 200, message: 'the detail view to settle' },
        );
      };
      await settle();
      const opened = await page.evaluate(PLACE);
      assert(opened.expanded === size.startsOpen, `the description starts ${opened.expanded ? 'expanded' : 'collapsed'}, not ${start}`);
      // The checks below open the description from collapsed, so close it where it starts expanded.
      if (opened.expanded) {
        await page.evaluate(`(${HEADING}).click(), true`);
        await page.waitFor(`!(${PLACE})?.expanded`, { message: 'the description to close' });
        await settle();
      }
      await page.evaluate(`(() => {
        const button = ${HEADING};
        let scroller = button.parentElement;
        while (scroller && getComputedStyle(scroller).overflowY !== 'auto') scroller = scroller.parentElement;
        scroller.scrollTop += button.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 200;
        return true;
      })()`);
      await sleep(150);
      before = await page.evaluate(PLACE);
      assert(!before.expanded, 'the description is collapsed');
      assert(Math.abs(before.heading - 200) <= 2, `the heading is 200px below the top of the detail view, not ${before.heading}px`);
    });
    if (!ready) continue;

    await t.check(`description (${size.name}): opening it keeps the heading in place, and the first line shows below it`, async () => {
      await activate(size.touch);
      await page.waitFor(`(${PLACE})?.expanded`, { message: 'the description to open' });
      await sleep(300);
      const after = await page.evaluate(PLACE);
      assert(Math.abs(after.heading - before.heading) <= 2, `the heading moved from ${before.heading}px to ${after.heading}px`);
      assert(after.body > after.heading && after.body < after.height - 20, `the first line is at ${after.body}px, in a view ${after.height}px high`);
    });

    await t.check(`description (${size.name}): closing it keeps the heading in place`, async () => {
      const open = await page.evaluate(PLACE);
      assert(open.heading >= 0 && open.heading < open.height, `the heading is out of view at ${open.heading}px, so it cannot be activated where it is`);
      await activate(size.touch);
      await page.waitFor(`!(${PLACE})?.expanded`, { message: 'the description to close' });
      await sleep(300);
      const after = await page.evaluate(PLACE);
      assert(Math.abs(after.heading - before.heading) <= 2, `the heading moved from ${before.heading}px to ${after.heading}px`);
    });
  }
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await page.send('Emulation.clearDeviceMetricsOverride');
}
