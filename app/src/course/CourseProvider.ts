import type { CourseData, CourseProvider } from './types'

export type { CourseData, CourseProvider }

export async function loadCourse(provider: CourseProvider): Promise<CourseData> {
  return await provider.getCourse()
}
