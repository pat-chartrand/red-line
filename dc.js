/* Petit moteur de rendu pour les pages de la maquette Ligne Rouge.
   Interprète les gabarits {{ ... }}, <sc-for>, <sc-if> et les gestionnaires onClick, etc. */
(function () {
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var WHOLE = /^\{\{\s*([^}]+?)\s*\}\}$/;
  var EVENTS = { onclick: 'click', onmousemove: 'mousemove', onmouseleave: 'mouseleave', onchange: 'input', oninput: 'input' };

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (partial) {
    var p = typeof partial === 'function' ? partial(this.state) : partial;
    this.state = Object.assign({}, this.state, p);
    if (this.__schedule) this.__schedule();
  };
  DCLogic.prototype.forceUpdate = function () { if (this.__schedule) this.__schedule(); };
  window.DCLogic = DCLogic;

  function resolve(path, scope) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    var parts = path.split('.');
    var v = scope[parts[0]];
    for (var i = 1; i < parts.length && v != null; i++) v = v[parts[i]];
    return v;
  }
  function interp(str, scope) {
    return str.replace(HOLE, function (_, p) { var v = resolve(p, scope); return v == null ? '' : String(v); });
  }
  function child(scope, name, value, index) {
    var s = Object.create(scope); s[name] = value; s.$index = index; return s;
  }

  function buildChildren(src, scope, out) {
    for (var n = src.firstChild; n; n = n.nextSibling) buildNode(n, scope, out);
  }
  function buildNode(n, scope, out) {
    if (n.nodeType === 3) { out.appendChild(document.createTextNode(interp(n.nodeValue, scope))); return; }
    if (n.nodeType !== 1) return;
    var tag = n.localName;
    if (tag === 'sc-if') { if (resolve(WHOLE.exec(n.getAttribute('value').trim())[1], scope)) buildChildren(n, scope, out); return; }
    if (tag === 'sc-for') {
      var list = resolve(WHOLE.exec(n.getAttribute('list').trim())[1], scope) || [];
      var as = n.getAttribute('as') || 'item';
      list.forEach(function (item, i) { buildChildren(n, child(scope, as, item, i), out); });
      return;
    }
    if (n.hasAttribute('data-for')) {
      var l2 = resolve(WHOLE.exec(n.getAttribute('data-for').trim())[1], scope) || [];
      var as2 = n.getAttribute('data-as') || 'item';
      l2.forEach(function (item, i) { out.appendChild(buildEl(n, child(scope, as2, item, i), true)); });
      return;
    }
    out.appendChild(buildEl(n, scope, false));
  }
  function buildEl(n, scope, skipFor) {
    var el = n.cloneNode(false), valueProp;
    var attrs = Array.prototype.slice.call(el.attributes);
    attrs.forEach(function (a) {
      var name = a.name, val = a.value;
      if (name.indexOf('hint-') === 0 || (skipFor && (name === 'data-for' || name === 'data-as'))) { el.removeAttribute(name); return; }
      if (val.indexOf('{{') === -1) return;
      var m = WHOLE.exec(val.trim());
      if (m) {
        var v = resolve(m[1], scope);
        if (EVENTS[name.toLowerCase()]) {
          el.removeAttribute(name);
          if (typeof v === 'function') el.addEventListener(EVENTS[name.toLowerCase()], v);
          return;
        }
        if (name === 'value') { el.removeAttribute(name); valueProp = v == null ? '' : String(v); return; }
        if (v === false || v == null) { el.removeAttribute(name); return; }
        el.setAttribute(name, String(v));
      } else {
        el.setAttribute(name, interp(val, scope));
      }
    });
    buildChildren(n, scope, el);
    if (valueProp !== undefined) el.value = valueProp;
    return el;
  }

  window.DC = {
    mount: function (Component) {
      var tpl = document.getElementById('dc').content;
      var root = document.getElementById('app');
      var comp = new Component({});
      var pending = false;
      function render() {
        pending = false;
        var active = document.activeElement, id = active && active.id, s = null, e = null;
        if (id && active.selectionStart != null) { s = active.selectionStart; e = active.selectionEnd; }
        var scope = comp.renderVals();
        var frag = document.createDocumentFragment();
        buildChildren(tpl, scope, frag);
        root.replaceChildren(frag);
        if (id) {
          var again = document.getElementById(id);
          if (again) { again.focus({ preventScroll: true }); if (s != null && again.setSelectionRange) again.setSelectionRange(s, e); }
        }
      }
      comp.__schedule = function () { if (!pending) { pending = true; requestAnimationFrame(render); } };
      render();
      if (comp.componentDidMount) comp.componentDidMount();
      if (location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
    }
  };
})();
