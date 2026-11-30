// Motor de créditos por interés. Funciones puras, no guarda saldos: todo sale del historial.
// Se carga DESPUÉS de motor.js (reutiliza su calendario de fechas). Expone window.Interes.
// Montos: números (internamente en centésimas). Fechas: 'AAAA-MM-DD'.
//
// credito = {
//   tipo: 'interes'   -> solo interés semanal (pct = % por semana, ej. 10), sin plazo
//         'intcap'    -> interés + capital por cuota (pct = % del MES; semanal ÷4, quincenal ÷2)
//   frecuencia: 'semanal' | 'quincenal' (solo-interés es solo semanal),
//   modo: 'cada15' | 'fijas', diasFijos: [15, 30],   // solo quincenal
//   base, pct, primera,
//   capCuota: 20, cambiosCap: [{ fecha, valor }],     // intcap: capital pactado (informativo)
//   fechas: { 3: fecha },                             // cambio manual de fecha de una cuota
//   pagos: [{ fecha, monto, c: false, just: '', adelanto: false }],  // adelanto: el asesor quiere adelantar cuotas con el sobrante
//   reagendas: [{ fecha, n, nueva, tipo, motivo, motivo2 }],
//   recalculos: [{ fecha }],                          // solo-interés: recalcular sobre el capital actual
//   cierre: null | { fecha }                          // refinanciado
// }
// Orden de un pago: interés vigente -> intereses pendientes (deuda por faltante, luego atrasadas de la más antigua)
//   -> [adelanto, si el asesor lo marca] -> capital.
// Si no alcanza el interés vigente: el faltante sale del capital abonado o queda como deuda (pide justificación).
// Si no alcanza una atrasada: lo que falta sigue pendiente.
(function (root) {
  const M = typeof module !== 'undefined' ? require('./motor.js') : root.Motor;
  const C = x => Math.round(x * 100);
  const toD = s => new Date(s + 'T12:00:00Z');
  const add = (s, n) => { const d = toD(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) };
  const domingo = s => toD(s).getUTCDay() === 0;
  const porFecha = (a, b) => a.fecha.localeCompare(b.fecha) || a.n - b.n;

  function validar(cr) {
    if (cr.tipo !== 'interes' && cr.tipo !== 'intcap') throw new Error('Tipo de crédito no válido');
    if (!(C(cr.base) > 0)) throw new Error('La base debe ser mayor que 0');
    if (!(Number(cr.pct) > 0)) throw new Error('El porcentaje de interés debe ser mayor que 0');
    if (!cr.primera) throw new Error('Falta la fecha de la primera cuota');
    if (cr.tipo === 'interes' && cr.frecuencia !== 'semanal') throw new Error('El crédito de solo interés es semanal');
    if (cr.tipo === 'intcap' && cr.frecuencia !== 'semanal' && cr.frecuencia !== 'quincenal') throw new Error('Interés + capital es semanal o quincenal');
  }
  // Interés (en centésimas) de cada cuota al abrir el crédito
  function interesInicial(cr) {
    const mes = C(cr.base) * Number(cr.pct) / 100;
    return Math.round(cr.tipo === 'interes' ? mes : mes / (cr.frecuencia === 'semanal' ? 4 : 2));
  }

  // Cuotas (una por período, sin fin). Genera hasta unas 6 semanas después de "hasta".
  function calendario(cr, hasta) {
    validar(cr);
    const lim = add(hasta || cr.primera, 45), i0 = interesInicial(cr);
    let N = 8, f;
    for (; ;) {
      f = M.calendario({ frecuencia: cr.frecuencia, modo: cr.modo, diasFijos: cr.diasFijos, primera: cr.primera, cuota: 1, saldoInicial: N, fechas: cr.fechas });
      if (f[N - 1].fecha > lim || N >= 2000) break;
      N *= 2;
    }
    return f.map(q => ({ n: q.n, fecha: q.fecha, interes: i0, pagado: 0, cerrada: false, faltante: 0, reagenda: null }));
  }

  // Intereses que un pago hecho en "f" puede cubrir: vencidos sin cerrar + la cuota en curso
  // (si f no es día de cuota y la cuota en curso aún no está cerrada).
  function porCobrar(cuotas, f) {
    const orden = [...cuotas].sort(porFecha), lista = orden.filter(q => !q.cerrada && q.fecha <= f);
    if (!orden.some(q => q.fecha === f)) { const prox = orden.find(q => q.fecha > f); if (prox && !prox.cerrada) lista.push(prox) }
    return lista;
  }
  const pactado = (cr, f) => (cr.cambiosCap || []).slice().sort((a, b) => a.fecha.localeCompare(b.fecha)).reduce((v, c) => c.fecha <= f ? c.valor : v, cr.capCuota || 0);

  // Estado con todo lo registrado hasta "hasta" (inclusive)
  function estado(cr, hasta) {
    const cuotas = calendario(cr, hasta), base = C(cr.base);
    const eventos = [
      ...(cr.reagendas || []).map((e, i) => ({ ...e, t: 0, i })),
      ...(cr.pagos || []).map((e, i) => ({ ...e, t: 1, i })),
      ...(cr.tipo === 'interes' ? (cr.recalculos || []).map((e, i) => ({ ...e, t: 2, i })) : [])
    ].filter(e => e.fecha <= hasta).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.t - b.t || a.i - b.i);
    let capital = base, deuda = 0, cierre = null;
    const aplicados = [];
    for (const e of eventos) {
      if (cierre) break;
      if (e.t === 0) { const q = cuotas[e.n - 1]; if (q) { q.fecha = e.nueva; q.reagenda = e } continue }
      if (e.t === 2) {
        // El nuevo interés rige desde la siguiente cuota que aún no tiene abono
        const nuevo = Math.round(capital * Number(cr.pct) / 100);
        cuotas.forEach(q => { if (q.fecha > e.fecha && !q.pagado) q.interes = nuevo });
        continue;
      }
      const a = { i: e.i, fecha: e.fecha, monto: C(e.monto), deuda: 0, interes: 0, capital: 0, faltante: 0, desdeCapital: 0, aDeuda: 0, adelanto: 0, sobra: 0, cancelo: false, diferencia: 0 };
      let resta = a.monto, x;
      const orden = [...cuotas].sort(porFecha), pact = C(pactado(cr, e.fecha));
      const pagarInteres = q => { x = Math.min(resta, q.interes - q.pagado); q.pagado += x; resta -= x; a.interes += x; if (q.pagado >= q.interes) q.cerrada = true };
      // 1) Interés vigente: la cuota del día (o, entre cobros, la cuota en curso)
      const vig = orden.find(q => q.fecha === e.fecha) || orden.find(q => q.fecha > e.fecha);
      if (vig && !vig.cerrada && resta > 0) {
        pagarInteres(vig);
        if (!vig.cerrada && vig.fecha === e.fecha) {
          // No alcanzó el interés del día: el faltante sale de lo abonado a capital; si no alcanza, queda como deuda
          const f = vig.interes - vig.pagado, tomar = Math.min(f, Math.max(0, base - capital));
          capital += tomar; deuda += f - tomar;
          a.faltante += f; a.desdeCapital += tomar; a.aDeuda += f - tomar;
          vig.faltante = f; vig.pagado = vig.interes; vig.cerrada = true;
        }
      }
      // 2) Intereses pendientes: primero la deuda por faltante, luego las cuotas atrasadas (la más antigua primero).
      //    Lo que falte de una atrasada sigue pendiente.
      x = Math.min(resta, deuda); deuda -= x; resta -= x; a.deuda = x;
      for (const q of orden) { if (resta <= 0) break; if (q.fecha < e.fecha && !q.cerrada) pagarInteres(q) }
      // 3) Adelanto (solo si el asesor lo marcó): capital pactado de esta cuota y luego las cuotas siguientes
      if (e.adelanto && resta > 0) {
        x = Math.min(resta, pact, capital); capital -= x; resta -= x; a.capital += x;
        for (const q of orden) {
          if (resta <= 0) break;
          if (q.cerrada || q.fecha <= e.fecha || q === vig) continue;
          const antes = a.interes; pagarInteres(q); a.adelanto += a.interes - antes;
          if (q.cerrada) { x = Math.min(resta, pact, capital); capital -= x; resta -= x; a.capital += x }
        }
      }
      // 4) Capital
      if (resta > 0) { x = Math.min(resta, capital); capital -= x; resta -= x; a.capital += x }
      a.sobra = resta;
      if (capital === 0 && deuda === 0) { cierre = { fecha: e.fecha, motivo: 'cancelo' }; a.cancelo = true }
      else if (e.c) { cierre = { fecha: e.fecha, motivo: 'c' }; a.cancelo = true; a.diferencia = capital + deuda }
      a.sinJustificar = a.faltante > 0 && !(e.just || '').trim();
      aplicados.push(a);
    }
    const u = a => { const o = { ...a }; ['monto', 'deuda', 'interes', 'capital', 'faltante', 'desdeCapital', 'aDeuda', 'adelanto', 'sobra', 'diferencia'].forEach(k => o[k] = a[k] / 100); return o };
    const prox = porCobrar(cuotas, hasta)[0];
    return {
      cuotas, cierre, aplicados: aplicados.map(u),
      capital: capital / 100, deuda: deuda / 100, saldo: (capital + deuda) / 100,
      cuotaMinima: (prox ? prox.interes : cuotas[0].interes) / 100, pactado: pactado(cr, hasta)
    };
  }

  // Lo que debe pagar para cancelar hoy: capital + deuda + intereses vencidos + interés de la semana en curso
  function cancelarMonto(cr, fecha) {
    const e = estado(cr, fecha);
    return (C(e.capital) + C(e.deuda) + porCobrar(e.cuotas, fecha).reduce((s, q) => s + q.interes - q.pagado, 0)) / 100;
  }

  // Cómo se repartiría un pago antes de guardarlo (null si el crédito ya está cerrado)
  function previsualizar(cr, fecha, monto, extra = {}) {
    const pagos = [...(cr.pagos || []), { fecha, monto, ...extra }];
    return estado({ ...cr, pagos }, fecha).aplicados.find(a => a.i === pagos.length - 1) || null;
  }

  const cerradoAntes = (cr, e, fecha) => !!((e.cierre && e.cierre.fecha < fecha) || (cr.cierre && cr.cierre.fecha < fecha));

  // null = no sale en la lista de ese día. hoy_ = fecha real (en días futuros solo es atraso lo vencido hasta hoy)
  function agenda(cr, fecha, hoy_ = fecha) {
    const limite = fecha > hoy_ ? add(hoy_, 1) : fecha, e = estado(cr, fecha);
    if (cerradoAntes(cr, e, fecha)) return null;
    const { cuotas } = e;
    // Una atrasada con abono parcial sigue pendiente (lo que falta del interés se debe)
    const atrasadas = cuotas.filter(q => q.fecha < limite && !q.cerrada).sort(porFecha);
    const hoy = cuotas.filter(q => q.fecha === fecha), pagosHoy = (cr.pagos || []).filter(p => p.fecha === fecha);
    const toca = !domingo(fecha) && (atrasadas.length || hoy.length);
    if (!toca && !pagosHoy.length) return null;
    const debe = [...atrasadas, ...hoy.filter(q => !q.cerrada)];
    return {
      saldo: e.saldo, capital: e.capital, deuda: e.deuda, interesCuota: e.cuotaMinima, pactado: e.pactado,
      debe: debe.length, atrasadas: atrasadas.length, desde: atrasadas.length ? atrasadas[0].fecha : null,
      adelantado: hoy.length > 0 && hoy.every(q => q.cerrada) && !atrasadas.length && !pagosHoy.length,
      plazoVencido: false,
      resto: cuotas.filter(q => q.fecha <= fecha && !q.cerrada && q.pagado).reduce((s, q) => s + q.interes - q.pagado, 0) / 100,
      pagadoHoy: pagosHoy.reduce((s, p) => s + C(p.monto), 0) / 100,
      pendientes: debe.map(q => ({ n: q.n, fecha: q.fecha }))
    };
  }

  // Valida y devuelve la reagenda lista para guardar (mismas reglas que Motor.reagendar)
  function reagendar(cr, { fecha, n, nueva, tipo, motivo, motivo2 }) {
    const e = estado(cr, fecha);
    if (cerradoAntes(cr, e, fecha)) throw new Error('El crédito está cerrado');
    const q = e.cuotas[n - 1];
    if (!q) throw new Error('La cuota no existe');
    if (q.pagado || q.cerrada) throw new Error('Esa cuota ya tiene abono');
    if (!motivo || !motivo.trim()) throw new Error('Falta la justificación');
    if (!nueva || nueva <= fecha || nueva <= q.fecha) throw new Error('La nueva fecha debe ser posterior a hoy y a la fecha de la cuota');
    if (domingo(nueva)) throw new Error('No se cobra los domingos');
    const sig = e.cuotas[n];
    if (sig && nueva >= sig.fecha && !(motivo2 || '').trim()) {
      const err = new Error('La fecha alcanza la próxima cuota (' + sig.fecha + '): falta la segunda justificación');
      err.requiereSegunda = true; throw err;
    }
    return { fecha, n, nueva, tipo: tipo || 'compromiso de pago', motivo: motivo.trim(), motivo2: (motivo2 || '').trim() };
  }

  const api = { calendario, estado, agenda, reagendar, previsualizar, cancelarMonto, pactado, interesInicial, nota: M.nota };
  if (typeof module !== 'undefined') module.exports = api; else root.Interes = api;
})(this);