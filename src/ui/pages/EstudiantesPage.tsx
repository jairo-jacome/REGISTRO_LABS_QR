import { useMemo, useState } from 'react'
import { AlertCircle, Search, Trash2, Users } from 'lucide-react'
import { useApp } from '../app/AppContext'
import { useLiveQuery } from '../hooks/useLiveQuery'
import {
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Spinner,
  Table,
  Td,
  Th,
} from '../components/primitives'
import { formatDate } from '../lib/format'

export function EstudiantesPage() {
  const app = useApp()
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const { data: students, loading, reload } = useLiveQuery(() => app.listStudents(), [], { live: true })
  const { data: careers } = useLiveQuery(() => app.listCareers(), [])

  async function handleDelete(id: string, name: string) {
    if (
      !window.confirm(
        `¿Eliminar al estudiante «${name}»? Se borrarán también TODOS sus registros de uso.`,
      )
    )
      return
    setError(null)
    try {
      await app.deleteStudent(id)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al eliminar el estudiante.')
    }
  }

  const careerName = useMemo(() => {
    const map = new Map((careers ?? []).map((c) => [c.id, c.name]))
    return (id: string | null) => (id ? (map.get(id) ?? '—') : '—')
  }, [careers])

  const filtered = useMemo(() => {
    if (!students) return []
    const q = query.trim().toLowerCase()
    if (!q) return students
    return students.filter(
      (s) =>
        s.studentCode.toLowerCase().includes(q) ||
        s.firstName.toLowerCase().includes(q) ||
        s.lastName.toLowerCase().includes(q),
    )
  }, [students, query])

  return (
    <div>
      <PageHeader
        title="Estudiantes"
        subtitle={`${students?.length ?? 0} estudiantes registrados en el sistema.`}
      />

      <div className="relative mb-4 max-w-sm">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" />
        <Input
          className="pl-9"
          placeholder="Buscar por código o nombre…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      <Card>
        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState icon={<Users className="size-8" />} message="No se encontraron estudiantes." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Código</Th>
                <Th>Estudiante</Th>
                <Th>Carrera</Th>
                <Th>Registrado</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-canvas/60">
                  <Td className="font-mono text-xs">{s.studentCode}</Td>
                  <Td className="font-medium">
                    {s.firstName} {s.lastName}
                  </Td>
                  <Td>{careerName(s.careerId)}</Td>
                  <Td className="text-ink-soft">{formatDate(s.createdAt)}</Td>
                  <Td className="text-right">
                    <Button
                      variant="danger"
                      className="h-8 px-2.5 text-xs"
                      onClick={() => void handleDelete(s.id, `${s.firstName} ${s.lastName}`)}
                      title="Eliminar estudiante"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  )
}
