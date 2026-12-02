/* Простір імен серії «Майстер з нуля». Курси — пакети даних, симуляції — реєстр віджетів. */
window.MZ = {
  version: '1.0.0',
  courses: {}, order: [],
  registerCourse(c) {
    this.courses[c.id] = c; if (!this.order.includes(c.id)) this.order.push(c.id);
    // нормалізація: id вправ, плоский список уроків
    c.flat = []; c.exIndex = {};
    (c.chapters || []).forEach((ch, ci) => {
      ch.lessons.forEach((l, li) => { l.ch = ch.id; l.ci = ci; l.ex.forEach((e, i) => { e.id = e.id || `${c.id}:${l.id}:${i}`; e.src = l.id; c.exIndex[e.id] = e; }); c.flat.push({ type: 'lesson', id: l.id, ch: ch.id, ref: l }); });
      (ch.test.extra || []).forEach((e, i) => { e.id = e.id || `${c.id}:${ch.id}:x${i}`; e.src = ch.id; c.exIndex[e.id] = e; });
      c.flat.push({ type: 'test', id: 'T' + ch.id, ch: ch.id, ref: ch });
    });
  }
};
