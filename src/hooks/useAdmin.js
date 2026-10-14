import { useOutletContext } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useBankStore } from '../store/bankStore.js'
import { useAdminStore } from '../store/adminStore.js'
import { useAuthStore } from '../store/authStore.js'
import { fetchAdminSnapshot, runAdminAction } from '../services/adminApi.js'

export function useAdminConsole() {
  const bankRevision = useBankStore((s) => s.revision)
  const adminRevision = useAdminStore((s) => s.revision)
  const userId = useAuthStore((s) => s.user?.id)
  const status = useAuthStore((s) => s.status)
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['admin', 'snapshot', userId, bankRevision, adminRevision],
    queryFn: fetchAdminSnapshot,
    enabled: status === 'authenticated' && userId === 'u-admin',
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    retry: false,
  })
  const mutation = useMutation({
    mutationFn: runAdminAction,
    onSuccess: (result, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'snapshot'] })
      if (!variables.quiet) toast.success(result.message)
    },
    onError: (error) => toast.error('Action was not saved', { description: error.message }),
  })

  const execute = async (type, payload, { quiet = false } = {}) => {
    try {
      const result = await mutation.mutateAsync({ type, payload, quiet })
      return { ok: true, ...result }
    } catch (error) {
      return { ok: false, error }
    }
  }

  return { ...query, execute, busy: mutation.isPending }
}

/** Admin child routes receive the one role-checked snapshot from their layout. */
export function useAdminData() {
  return useOutletContext()
}
