import { configureStore } from '@reduxjs/toolkit'
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

export const api = createApi({
  baseQuery: fetchBaseQuery({ baseUrl: '/api/' }),
  tagTypes: ['Tasks'],
  endpoints: (build) => ({
    tasks: build.query({ query: () => 'tasks', providesTags: ['Tasks'] }),
    developers: build.query({ query: () => 'developers' }),
    skills: build.query({ query: () => 'skills' }),
    createTask: build.mutation({
      query: (body) => ({ url: 'tasks', method: 'POST', body }),
      invalidatesTags: ['Tasks'],
    }),
    updateTask: build.mutation({
      query: ({ id, field, value, version }) => ({
        url: 'tasks/' + id + '/' + field,
        method: 'PUT',
        body: { version, [field === 'assignee' ? 'assigneeId' : 'status']: value },
      }),
      // Restore the server's current state after either success or a stale edit.
      invalidatesTags: ['Tasks'],
    }),
  }),
})

export function makeStore() {
  return configureStore({
    reducer: { [api.reducerPath]: api.reducer },
    middleware: (defaults) => defaults().concat(api.middleware),
  })
}

export function messageFor(error) {
  return error?.data?.detail || 'Could not reach Relay. Check the connection and try again.'
}
