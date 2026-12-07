import { format } from 'date-fns'
import { es } from 'date-fns/locale'

export const formatTime = (iso: string) => format(new Date(iso), 'HH:mm')
export const formatDate = (iso: string) => format(new Date(iso), 'dd MMM yyyy', { locale: es })
export const formatDateTime = (iso: string) =>
  format(new Date(iso), "dd MMM yyyy '·' HH:mm", { locale: es })
