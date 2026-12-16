/**
 * Exportación de la encuesta CSUQ a Excel: hoja «respuestas» (una fila por
 * estudiante, ítems 1–16 vacíos si «No aplica», puntajes por escala) y hoja
 * «resumen» (medias vs. normas, alfa de Cronbach y medias por ítem).
 * xlsx se carga bajo demanda con import() dinámico.
 */
import { format } from 'date-fns'
import type { CsuqResults } from '@/application/use-cases/getCsuqResults'
import { CSUQ_ITEMS, CSUQ_SCALE_LABELS } from '@/domain/csuq'

const round = (v: number | null, decimals = 4) =>
  v === null ? null : Math.round(v * 10 ** decimals) / 10 ** decimals

export async function exportCsuqExcel(results: CsuqResults): Promise<void> {
  const XLSX = await import('xlsx')
  const workbook = XLSX.utils.book_new()

  const itemHeaders = CSUQ_ITEMS.map((i) => `item${i.id}`)
  const respuestas = XLSX.utils.aoa_to_sheet([
    ['codigo', 'carrera', 'laboratorio', 'fecha', 'usage_count', ...itemHeaders,
      'SysUse', 'InfoQual', 'IntQual', 'Overall', 'comentario'],
    ...[...results.rows]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((r) => [
        r.studentCode,
        r.careerName ?? null,
        r.laboratoryCode ?? null,
        format(new Date(r.createdAt), 'yyyy-MM-dd HH:mm'),
        r.usageCount,
        ...r.answers.map((a) => a ?? null),
        round(r.scores.sysUse),
        round(r.scores.infoQual),
        round(r.scores.intQual),
        round(r.scores.overall),
        r.comment ?? null,
      ]),
  ])
  respuestas['!cols'] = [
    { wch: 8 }, { wch: 28 }, { wch: 12 }, { wch: 17 }, { wch: 11 },
    ...itemHeaders.map(() => ({ wch: 7 })),
    { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 60 },
  ]
  XLSX.utils.book_append_sheet(workbook, respuestas, 'respuestas')

  const { summary, settings } = results
  const resumen = XLSX.utils.aoa_to_sheet([
    ['Encuesta CSUQ v3 — resumen'],
    ['Generado:', format(new Date(), 'yyyy-MM-dd HH:mm')],
    ['Respuestas:', summary.responses],
    ['Estado:', settings.open ? 'abierta' : 'cerrada'],
    ['Exige registros de uso:', settings.requireUsage ? 'sí' : 'no'],
    ['Escala:', `1 = ${CSUQ_SCALE_LABELS.min} … 7 = ${CSUQ_SCALE_LABELS.max} (menor = mejor); «${CSUQ_SCALE_LABELS.notApplicable}» vacío`],
    [],
    ['Escala', 'Media', 'n', 'Norma (Lewis 2002)', 'Media − norma', 'Alfa de Cronbach', 'n (casos completos)'],
    ...summary.scales.map((s) => [
      s.label,
      round(s.mean),
      s.n,
      s.norm,
      s.mean === null ? '' : round(s.mean - s.norm),
      s.alpha === null ? '—' : round(s.alpha),
      s.alphaN,
    ]),
    [],
    ['Ítem', 'Texto', 'Escala', 'Media', 'Respondidas', 'No aplica'],
    ...summary.items.map((i) => [
      i.id,
      i.text,
      i.subscale ? summary.scales.find((s) => s.scale === i.subscale)?.label ?? '' : 'Solo global',
      round(i.mean),
      i.answered,
      i.notApplicable,
    ]),
  ])
  resumen['!cols'] = [{ wch: 26 }, { wch: 70 }, { wch: 26 }, { wch: 18 }, { wch: 14 }, { wch: 16 }, { wch: 18 }]
  XLSX.utils.book_append_sheet(workbook, resumen, 'resumen')

  XLSX.writeFile(workbook, `encuesta_csuq_${format(new Date(), 'yyyyMMdd_HHmm')}.xlsx`)
}
