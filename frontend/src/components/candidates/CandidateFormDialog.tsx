import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { UserPlus } from 'lucide-react'
import { Dialog, DialogContent } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { Input, Label, FieldError } from '@/components/ui/Input'
import { useCreateCandidate, useUpdateCandidate } from '@/hooks/useCandidates'
import { toast } from '@/components/ui/Toaster'
import { apiErrorMessage } from '@/lib/api'
import type { Candidate } from '@/types'

const schema = z.object({
  name: z.string().min(1, 'Required'),
  email: z.string().email('Enter a valid email'),
  skills: z.string(),
  years_exp: z.coerce.number().int().min(0).max(50),
  seniority: z.string().min(1, 'Required'),
  location: z.string().min(1, 'Required'),
  current_role: z.string().min(1, 'Required'),
})
type FormInput = z.input<typeof schema>
type FormValues = z.output<typeof schema>

export function CandidateFormDialog({
  open,
  onOpenChange,
  editing,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  editing: Candidate | null
}) {
  const create = useCreateCandidate()
  const update = useUpdateCandidate()
  const busy = create.isPending || update.isPending

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', skills: '', years_exp: 2, seniority: 'MID', location: '', current_role: '' },
  })

  useEffect(() => {
    if (editing) {
      reset({
        name: editing.name,
        email: editing.email,
        skills: (editing.structured?.skills ?? []).join(', '),
        years_exp: editing.structured?.years_exp ?? 0,
        seniority: editing.structured?.seniority ?? 'MID',
        location: editing.structured?.location ?? '',
        current_role: editing.structured?.current_role ?? '',
      })
    } else {
      reset({ name: '', email: '', skills: '', years_exp: 2, seniority: 'MID', location: '', current_role: '' })
    }
  }, [editing, reset, open])

  const onSubmit = async (values: FormValues) => {
    const structured = {
      skills: values.skills.split(',').map((s) => s.trim()).filter(Boolean),
      years_exp: values.years_exp,
      seniority: values.seniority,
      location: values.location,
      current_role: values.current_role,
    }
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, body: { name: values.name, email: values.email, structured } })
        toast.success('Candidate updated')
      } else {
        await create.mutateAsync({
          name: values.name,
          email: values.email,
          source: 'INTERNAL',
          externalRef: `manual-${Date.now()}`,
          structured,
        })
        toast.success('Candidate added')
      }
      onOpenChange(false)
    } catch (error) {
      toast.error(apiErrorMessage(error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent
        open={open}
        title={editing ? 'Edit candidate' : 'Add candidate'}
        size="sm"
        footer={
          <Button type="submit" form="candidate-form" className="w-full" loading={busy} icon={<UserPlus className="h-4 w-4" />}>
            {editing ? 'Save changes' : 'Add candidate'}
          </Button>
        }
      >
        <form id="candidate-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="name">Name</Label>
              <Input id="name" {...register('name')} />
              <FieldError>{errors.name?.message}</FieldError>
            </div>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" {...register('email')} />
              <FieldError>{errors.email?.message}</FieldError>
            </div>
          </div>

          <div>
            <Label htmlFor="skills">Skills (comma-separated)</Label>
            <Input id="skills" placeholder="Java, Spring Boot, Kafka" {...register('skills')} />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="years_exp">Years exp.</Label>
              <Input id="years_exp" type="number" min={0} {...register('years_exp')} />
            </div>
            <div>
              <Label htmlFor="seniority">Seniority</Label>
              <Input id="seniority" placeholder="MID" {...register('seniority')} />
            </div>
            <div>
              <Label htmlFor="location">Location</Label>
              <Input id="location" {...register('location')} />
            </div>
          </div>

          <div>
            <Label htmlFor="current_role">Current role</Label>
            <Input id="current_role" {...register('current_role')} />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
