// Motor de agenda. No guarda estados: todo se calcula a partir del historial.
// Fechas: 'AAAA-MM-DD'. Montos: números (internamente en centésimas).
//
// credito = {
//   frecuencia: 'diario' | 'semanal' | 'quincenal',
//   modo: 'cada15' | 'fijas', diasFijos: [15, 30],   // solo quincenal
//   primera: fecha de la primera cuota (o "próxima fecha" al activar uno existente),
//   cuota, saldoInicial,
//   atrasadas: 0,            // solo créditos existentes
//   fechas: { 3: fecha },    // cambio manual del asesor para una cuota
//   pagos: [{ fecha, monto, c: false, orden: [numeros de cuota] }],
//   reagendas: [{ fecha, n, nueva, tipo, motivo, motivo2 }],
//   cierre: null | { fecha, motivo: 'ref' }
// }
(function (root) {
  const C = x => Math.round(x * 100);
  const toD = s => new Date(s + 'T12:00:00Z');
  const iso = d => d.toISOString().slice(0, 10);
  const add = (s, n) => { const d = toD(s); d.setUTCDate(d.getUTCDate() + n); return iso(d) };
  const domingo = s => toD(s).getUTCDay() === 0;
  const aSabado = s => domingo(s) ? add(s, -1) : s;
  const habil = (s, paso) => { while (domingo(s)) s = add(s, paso); return s };

  // Primera fecha fija >= desde (sin ajustar domingo)
  function fijaDesde(desde, dias) {
    let [y, m] = desde.split('-').map(Number);
    for (;;) {
      const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const f = [...dias].sort((a, b) => a - b)
        .map(d => iso(new Date(Date.UTC(y, m - 1, Math.min(d, ultimo), 12))))
        .find(f => f >= desde);
      if (f) return f;
      desde = iso(new Date(Date.UTC(y, m, 1, 12)));[y, m] = desde.split('-').map(Number);
    }
  }

  // Fecha de la primera cuota de un crédito nuevo o refinanciado
  function primeraCuota(inicio, frecuencia, modo, diasFijos) {
    if (frecuencia === 'diario') return habil(add(inicio, 1), 1);
    if (frecuencia === 'semanal') return aSabado(add(inicio, 7));
    if (modo === 'fijas') return aSabado(fijaDesde(add(inicio, 1), diasFijos));
    return aSabado(add(inicio, 15));
  }

  function calendario(cr) {
    if (!(C(cr.cuota) > 0) || !(C(cr.saldoInicial) > 0)) throw new Error('Cuota y saldo deben ser mayores que 0');
    if (!cr.primera) throw new Error('Falta la fecha de la primera cuota');
    if (cr.modo === 'fijas' && !(cr.diasFijos || []).length) throw new Error('Faltan los días fijos');
    // Si la cuota viene redondeada (100 / 30 = 3.33), manda el número de cuotas del plazo
    const redondeo = cr.num > 0 && Math.abs(C(cr.cuota) * cr.num - C(cr.saldoInicial)) <= cr.num && C(cr.saldoInicial) > C(cr.cuota) * (cr.num - 1);
    const total = redondeo ? cr.num : Math.ceil(C(cr.saldoInicial) / C(cr.cuota)), atr = cr.atrasadas || 0;
    if (atr > total) throw new Error('Hay más cuotas atrasadas que cuotas pendientes');
    const salto = { semanal: 7, quincenal: 15 }[cr.frecuencia];
    const esFija = cr.frecuencia === 'quincenal' && cr.modo === 'fijas';
    // i = 0 es "primera"; i negativo son atrasadas de un crédito existente
    const fechas = {};
    if (cr.frecuencia === 'diario') {
      let f = habil(cr.primera, 1);
      for (let i = 0; i < total - atr; i++) { fechas[i] = f; f = habil(add(f, 1), 1) }
      f = habil(cr.primera, 1);
      for (let i = -1; i >= -atr; i--) { f = habil(add(f, -1), -1); fechas[i] = f }
    } else if (esFija) {
      let f = fijaDesde(cr.primera, cr.diasFijos);
      for (let i = 0; i < total - atr; i++) { fechas[i] = aSabado(f); f = fijaDesde(add(f, 1), cr.diasFijos) }
      let desde = add(cr.primera, -1), i = -1;
      while (i >= -atr) {
        let ini = add(desde, -62), prev = null, x = fijaDesde(ini, cr.diasFijos);
        while (x <= desde) { prev = x; x = fijaDesde(add(x, 1), cr.diasFijos) }
        fechas[i--] = aSabado(prev); desde = add(prev, -1);
      }
    } else {
      if (!salto) throw new Error('Frecuencia no válida');
      for (let i = -atr; i < total - atr; i++) fechas[i] = aSabado(add(cr.primera, salto * i));
    }
    return Array.from({ length: total }, (_, k) => ({
      n: k + 1,
      fecha: (cr.fechas || {})[k + 1] || fechas[k - atr],
      monto: k === total - 1 ? C(cr.saldoInicial) - C(cr.cuota) * (total - 1) : C(cr.cuota),
      pagado: 0, reagenda: null
    }));
  }

  // Estado del crédito con todo lo registrado hasta "hasta" (inclusive)
  function estado(cr, hasta) {
    const cuotas = calendario(cr);
    const eventos = [
      ...(cr.reagendas || []).map((e, i) => ({ ...e, t: 0, i })),
      ...(cr.pagos || []).map((e, i) => ({ ...e, t: 1, i }))
    ].filter(e => e.fecha <= hasta)
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.t - b.t || a.i - b.i);
    let saldo = C(cr.saldoInicial);
    for (const e of eventos) {
      if (e.t === 0) {
        const q = cuotas[e.n - 1];
        if (q) { q.fecha = e.nueva; q.reagenda = e }
        continue;
      }
      let resta = C(e.monto); saldo -= resta;
      const abierta = q => q.pagado < q.monto;
      const lista = [
        ...(e.orden || []).map(n => cuotas[n - 1]).filter(Boolean),
        ...cuotas.filter(q => q.fecha === e.fecha),                                  // vigente
        ...cuotas.filter(q => q.fecha < e.fecha && !q.pagado).sort((a, b) => b.fecha.localeCompare(a.fecha)), // atrasadas, de la más reciente
        ...cuotas.filter(q => q.fecha > e.fecha),                                    // adelantos
        ...[...cuotas].reverse()                                                     // restos (solo si sobra)
      ];
      for (const q of lista) {
        if (resta <= 0) break;
        if (!abierta(q)) continue;
        const x = Math.min(resta, q.monto - q.pagado); q.pagado += x; resta -= x;
      }
    }
    return { cuotas, saldo: saldo / 100 };
  }

  function cerradoAntes(cr, fecha) {
    if (cr.cierre && cr.cierre.fecha < fecha) return true;
    const antes = (cr.pagos || []).filter(p => p.fecha < fecha);
    return antes.some(p => p.c) || antes.reduce((a, p) => a + C(p.monto), 0) >= C(cr.saldoInicial);
  }

  // null = no sale en la lista de ese día
  // hoy = fecha real. En días futuros solo es atraso lo vencido hasta hoy.
  function agenda(cr, fecha, hoy_ = fecha) {
    const limite = fecha > hoy_ ? add(hoy_, 1) : fecha;
    if (cerradoAntes(cr, fecha)) return null;
    const { cuotas, saldo } = estado(cr, fecha);
    // Una cuota con cualquier abono no cuenta como atrasada
    const atrasadas = cuotas.filter(q => q.fecha < limite && !q.pagado).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const hoy = cuotas.filter(q => q.fecha === fecha);
    const pagosHoy = (cr.pagos || []).filter(p => p.fecha === fecha);
    const vencido = saldo > 0 && cuotas.every(q => q.fecha < limite);
    const toca = !domingo(fecha) && (atrasadas.length || hoy.length || vencido);
    if (!toca && !pagosHoy.length) return null;
    const debe = [...atrasadas, ...hoy.filter(q => !q.pagado)];
    return {
      saldo,
      debe: debe.length,
      atrasadas: atrasadas.length,
      desde: atrasadas.length ? atrasadas[0].fecha : null,
      adelantado: hoy.length > 0 && hoy.every(q => q.pagado >= q.monto) && !atrasadas.length && !pagosHoy.length,
      plazoVencido: vencido,
      resto: cuotas.filter(q => q.fecha <= fecha && q.pagado).reduce((a, q) => a + q.monto - q.pagado, 0) / 100,
      pagadoHoy: pagosHoy.reduce((a, p) => a + C(p.monto), 0) / 100,
      pendientes: debe.map(q => ({ n: q.n, fecha: q.fecha }))
    };
  }

  // Valida y devuelve la reagenda lista para guardar en cr.reagendas
  function reagendar(cr, { fecha, n, nueva, tipo, motivo, motivo2 }) {
    if (cr.frecuencia === 'diario') throw new Error('Los créditos diarios no se reagendan');
    if (cerradoAntes(cr, fecha)) throw new Error('El crédito está cerrado');
    const { cuotas } = estado(cr, fecha), q = cuotas[n - 1];
    if (!q) throw new Error('La cuota no existe');
    if (q.pagado) throw new Error('Esa cuota ya tiene abono');
    if (!motivo || !motivo.trim()) throw new Error('Falta la justificación');
    if (!nueva || nueva <= fecha || nueva <= q.fecha) throw new Error('La nueva fecha debe ser posterior a hoy y a la fecha de la cuota');
    if (domingo(nueva)) throw new Error('No se cobra los domingos');
    const sig = cuotas[n];
    if (sig && nueva >= sig.fecha && !(motivo2 || '').trim()) {
      const err = new Error('La fecha alcanza la próxima cuota (' + sig.fecha + '): falta la segunda justificación');
      err.requiereSegunda = true; throw err;
    }
    return { fecha, n, nueva, tipo: tipo || 'compromiso de pago', motivo: motivo.trim(), motivo2: (motivo2 || '').trim() };
  }

  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const nota = (nombre, r) => `${nombre}: ${r.tipo} para el ${DIAS[toD(r.nueva).getUTCDay()]} ${r.nueva.slice(8)}/${r.nueva.slice(5, 7)}`;

  const api = { primeraCuota, calendario, estado, agenda, reagendar, nota };
  if (typeof module !== 'undefined') module.exports = api; else root.Motor = api;
})(this);