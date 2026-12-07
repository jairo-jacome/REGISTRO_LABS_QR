export interface Student {
  id: string
  /** Código institucional de estudiante (numérico, 4 a 6 dígitos). */
  studentCode: string
  firstName: string
  lastName: string
  careerId: string | null
  createdAt: string
}

export function studentFullName(student: Pick<Student, 'firstName' | 'lastName'>): string {
  return `${student.firstName} ${student.lastName}`.trim()
}
