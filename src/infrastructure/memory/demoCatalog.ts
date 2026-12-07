/**
 * GENERADO por scripts/gen-catalogo.mjs desde supabase/seeds/catalogo_computo.json.
 * No editar a mano. Mismos laboratorios, asignaturas, PAO, paralelos,
 * matriculados y horarios que la semilla real, pero con nombres de docentes
 * FICTICIOS (el bundle del modo demo puede ser público).
 */
import type { ScheduleSlot } from '@/domain/schedule'

export interface DemoCatalogSubject {
  lab: string
  name: string
  level: number | null
  parallel: string | null
  enrolled: number
  teacher: string
  schedule: ScheduleSlot[]
}

export const DEMO_CAPACITY = 45

export const DEMO_LABS: { code: string; name: string; career: string }[] = [
  {
    "code": "LC-MI",
    "name": "Laboratorio de Cómputo de Mantenimiento Industrial",
    "career": "Ingeniería en Mantenimiento Industrial"
  },
  {
    "code": "LC-IND1",
    "name": "Laboratorio de Cómputo de Industrial 1",
    "career": "Ingeniería Industrial"
  },
  {
    "code": "LC-IND2",
    "name": "Laboratorio de Cómputo de Industrial 2",
    "career": "Ingeniería Industrial"
  },
  {
    "code": "LC-MEC1",
    "name": "Laboratorio de Cómputo de Mecánica 1",
    "career": "Ingeniería Mecánica"
  },
  {
    "code": "LC-MEC2",
    "name": "Laboratorio de Cómputo de Mecánica 2",
    "career": "Ingeniería Mecánica"
  },
  {
    "code": "LC-AUT",
    "name": "Laboratorio de Cómputo de Automotriz",
    "career": "Ingeniería Automotriz"
  }
]

export const DEMO_SUBJECTS: DemoCatalogSubject[] = [
  {
    "lab": "LC-MI",
    "name": "Fundamentos de Programación",
    "level": 1,
    "parallel": "1",
    "enrolled": 27,
    "teacher": "Ing. Andrea Cárdenas (demo)",
    "schedule": [
      {
        "day": 1,
        "startTime": "09:00",
        "endTime": "11:00"
      },
      {
        "day": 3,
        "startTime": "09:00",
        "endTime": "11:00"
      }
    ]
  },
  {
    "lab": "LC-MI",
    "name": "Programación",
    "level": 2,
    "parallel": "1",
    "enrolled": 15,
    "teacher": "Ing. Andrea Cárdenas (demo)",
    "schedule": [
      {
        "day": 2,
        "startTime": "17:00",
        "endTime": "19:00"
      },
      {
        "day": 4,
        "startTime": "17:00",
        "endTime": "19:00"
      }
    ]
  },
  {
    "lab": "LC-MI",
    "name": "Programación",
    "level": 2,
    "parallel": "2",
    "enrolled": 15,
    "teacher": "Ing. Andrea Cárdenas (demo)",
    "schedule": [
      {
        "day": 4,
        "startTime": "11:00",
        "endTime": "13:00"
      },
      {
        "day": 5,
        "startTime": "11:00",
        "endTime": "13:00"
      }
    ]
  },
  {
    "lab": "LC-MI",
    "name": "Dibujo Técnico",
    "level": 2,
    "parallel": "1",
    "enrolled": 35,
    "teacher": "Ing. Bruno Salinas (demo)",
    "schedule": [
      {
        "day": 3,
        "startTime": "11:00",
        "endTime": "13:00"
      },
      {
        "day": 4,
        "startTime": "09:00",
        "endTime": "11:00"
      }
    ]
  },
  {
    "lab": "LC-MI",
    "name": "Dibujo Asistido por Computadora",
    "level": 3,
    "parallel": "1",
    "enrolled": 22,
    "teacher": "Ing. Bruno Salinas (demo)",
    "schedule": [
      {
        "day": 1,
        "startTime": "07:00",
        "endTime": "09:00"
      },
      {
        "day": 4,
        "startTime": "07:00",
        "endTime": "09:00"
      },
      {
        "day": 5,
        "startTime": "07:00",
        "endTime": "09:00"
      }
    ]
  },
  {
    "lab": "LC-IND2",
    "name": "Ingeniería de la Fiabilidad",
    "level": 7,
    "parallel": "1",
    "enrolled": 20,
    "teacher": "Ing. Carla Montalvo (demo)",
    "schedule": [
      {
        "day": 1,
        "startTime": "07:00",
        "endTime": "09:00"
      },
      {
        "day": 5,
        "startTime": "07:00",
        "endTime": "09:00"
      }
    ]
  },
  {
    "lab": "LC-IND2",
    "name": "Fundamentos de Programación",
    "level": 3,
    "parallel": "1",
    "enrolled": 20,
    "teacher": "Ing. Andrea Cárdenas (demo)",
    "schedule": [
      {
        "day": 3,
        "startTime": "07:00",
        "endTime": "09:00"
      },
      {
        "day": 5,
        "startTime": "09:00",
        "endTime": "11:00"
      }
    ]
  },
  {
    "lab": "LC-MEC2",
    "name": "CAD",
    "level": 2,
    "parallel": "2",
    "enrolled": 23,
    "teacher": "Ing. Darío Villacís (demo)",
    "schedule": [
      {
        "day": 1,
        "startTime": "15:00",
        "endTime": "17:00"
      }
    ]
  },
  {
    "lab": "LC-MEC2",
    "name": "Mecanismos",
    "level": null,
    "parallel": null,
    "enrolled": 20,
    "teacher": "Ing. Darío Villacís (demo)",
    "schedule": [
      {
        "day": 4,
        "startTime": "14:00",
        "endTime": "16:00"
      }
    ]
  },
  {
    "lab": "LC-MEC2",
    "name": "MEF",
    "level": null,
    "parallel": null,
    "enrolled": 20,
    "teacher": "Ing. Elena Proaño (demo)",
    "schedule": [
      {
        "day": 3,
        "startTime": "14:00",
        "endTime": "16:00"
      },
      {
        "day": 5,
        "startTime": "07:00",
        "endTime": "09:00"
      }
    ]
  },
  {
    "lab": "LC-MEC2",
    "name": "Vibraciones Mecánicas",
    "level": 7,
    "parallel": "1",
    "enrolled": 24,
    "teacher": "Ing. Fabián Ordóñez (demo)",
    "schedule": []
  },
  {
    "lab": "LC-MEC2",
    "name": "Metodología de la Investigación",
    "level": 2,
    "parallel": "1",
    "enrolled": 13,
    "teacher": "Ing. Fabián Ordóñez (demo)",
    "schedule": []
  },
  {
    "lab": "LC-MEC2",
    "name": "Electrónica",
    "level": 7,
    "parallel": "1",
    "enrolled": 34,
    "teacher": "Ing. Gloria Tapia (demo)",
    "schedule": [
      {
        "day": 1,
        "startTime": "09:00",
        "endTime": "11:00"
      },
      {
        "day": 2,
        "startTime": "11:00",
        "endTime": "13:00"
      },
      {
        "day": 5,
        "startTime": "11:00",
        "endTime": "13:00"
      }
    ]
  },
  {
    "lab": "LC-MEC2",
    "name": "Instrumentación",
    "level": 6,
    "parallel": "1",
    "enrolled": 20,
    "teacher": "Ing. Hugo Arcos (demo)",
    "schedule": [
      {
        "day": 3,
        "startTime": "09:00",
        "endTime": "11:00"
      }
    ]
  },
  {
    "lab": "LC-MEC2",
    "name": "Estructuras Metálicas",
    "level": null,
    "parallel": null,
    "enrolled": 43,
    "teacher": "Ing. Inés Paredes (demo)",
    "schedule": []
  },
  {
    "lab": "LC-MEC1",
    "name": "Métodos Numéricos",
    "level": 4,
    "parallel": "1",
    "enrolled": 17,
    "teacher": "Ing. Julio Bermeo (demo)",
    "schedule": [
      {
        "day": 2,
        "startTime": "11:00",
        "endTime": "13:00"
      },
      {
        "day": 3,
        "startTime": "11:00",
        "endTime": "13:00"
      },
      {
        "day": 5,
        "startTime": "11:00",
        "endTime": "13:00"
      }
    ]
  },
  {
    "lab": "LC-MEC1",
    "name": "Álgebra Lineal",
    "level": 1,
    "parallel": "1",
    "enrolled": 32,
    "teacher": "Ing. Julio Bermeo (demo)",
    "schedule": [
      {
        "day": 3,
        "startTime": "07:00",
        "endTime": "09:00"
      }
    ]
  },
  {
    "lab": "LC-MEC1",
    "name": "Estadística",
    "level": 5,
    "parallel": "1",
    "enrolled": 28,
    "teacher": "Ing. Julio Bermeo (demo)",
    "schedule": [
      {
        "day": 5,
        "startTime": "09:00",
        "endTime": "11:00"
      }
    ]
  },
  {
    "lab": "LC-MEC1",
    "name": "Dibujo Asistido por Computadora",
    "level": 2,
    "parallel": "1",
    "enrolled": 19,
    "teacher": "Ing. Karina Espín (demo)",
    "schedule": [
      {
        "day": 1,
        "startTime": "15:00",
        "endTime": "17:00"
      }
    ]
  },
  {
    "lab": "LC-MEC1",
    "name": "Fundamentos de Programación",
    "level": null,
    "parallel": "1",
    "enrolled": 30,
    "teacher": "Ing. Luis Montero (demo)",
    "schedule": [
      {
        "day": 1,
        "startTime": "07:00",
        "endTime": "09:00"
      },
      {
        "day": 4,
        "startTime": "07:00",
        "endTime": "09:00"
      }
    ]
  },
  {
    "lab": "LC-MEC1",
    "name": "Fundamentos de Programación",
    "level": null,
    "parallel": "2",
    "enrolled": 6,
    "teacher": "Ing. Luis Montero (demo)",
    "schedule": [
      {
        "day": 2,
        "startTime": "15:00",
        "endTime": "17:00"
      },
      {
        "day": 4,
        "startTime": "15:00",
        "endTime": "17:00"
      }
    ]
  },
  {
    "lab": "LC-MEC1",
    "name": "Fundamentos de Programación",
    "level": null,
    "parallel": "3",
    "enrolled": 21,
    "teacher": "Ing. Luis Montero (demo)",
    "schedule": [
      {
        "day": 1,
        "startTime": "11:00",
        "endTime": "13:00"
      },
      {
        "day": 5,
        "startTime": "07:00",
        "endTime": "09:00"
      }
    ]
  },
  {
    "lab": "LC-AUT",
    "name": "Diseño Automotriz",
    "level": 7,
    "parallel": "1",
    "enrolled": 21,
    "teacher": "Ing. Mónica Rosero (demo)",
    "schedule": [
      {
        "day": 3,
        "startTime": "07:00",
        "endTime": "09:00"
      },
      {
        "day": 4,
        "startTime": "07:00",
        "endTime": "09:00"
      },
      {
        "day": 5,
        "startTime": "07:00",
        "endTime": "09:00"
      }
    ]
  },
  {
    "lab": "LC-AUT",
    "name": "Diseño Automotriz",
    "level": 7,
    "parallel": "2",
    "enrolled": 23,
    "teacher": "Ing. Mónica Rosero (demo)",
    "schedule": [
      {
        "day": 2,
        "startTime": "15:00",
        "endTime": "17:00"
      },
      {
        "day": 3,
        "startTime": "09:00",
        "endTime": "11:00"
      },
      {
        "day": 4,
        "startTime": "11:00",
        "endTime": "13:00"
      }
    ]
  },
  {
    "lab": "LC-AUT",
    "name": "DAC",
    "level": 2,
    "parallel": "1",
    "enrolled": 31,
    "teacher": "Ing. Mónica Rosero (demo)",
    "schedule": [
      {
        "day": 2,
        "startTime": "09:00",
        "endTime": "11:00"
      },
      {
        "day": 2,
        "startTime": "13:00",
        "endTime": "15:00"
      },
      {
        "day": 3,
        "startTime": "11:00",
        "endTime": "13:00"
      }
    ]
  },
  {
    "lab": "LC-AUT",
    "name": "DAC",
    "level": 2,
    "parallel": "2",
    "enrolled": 24,
    "teacher": "Ing. Néstor Zambrano (demo)",
    "schedule": [
      {
        "day": 4,
        "startTime": "13:00",
        "endTime": "17:00"
      },
      {
        "day": 5,
        "startTime": "13:00",
        "endTime": "15:00"
      }
    ]
  },
  {
    "lab": "LC-AUT",
    "name": "Fundamentos de Programación",
    "level": 1,
    "parallel": "1",
    "enrolled": 27,
    "teacher": "Ing. Luis Montero (demo)",
    "schedule": [
      {
        "day": 1,
        "startTime": "15:00",
        "endTime": "17:00"
      },
      {
        "day": 3,
        "startTime": "15:00",
        "endTime": "17:00"
      }
    ]
  },
  {
    "lab": "LC-IND1",
    "name": "Simulación de Procesos",
    "level": 8,
    "parallel": "1",
    "enrolled": 26,
    "teacher": "Ing. Olga Chicaiza (demo)",
    "schedule": [
      {
        "day": 3,
        "startTime": "07:00",
        "endTime": "09:00"
      },
      {
        "day": 4,
        "startTime": "07:00",
        "endTime": "09:00"
      },
      {
        "day": 5,
        "startTime": "11:00",
        "endTime": "13:00"
      }
    ]
  }
]

/** Docentes sin asignatura (ficticios). */
export const DEMO_EXTRA_TEACHERS: string[] = ["Ing. Pablo Recalde (demo)","Ing. Rocío Andino (demo)"]
