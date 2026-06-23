import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ClientFormData, ClientSize, Client } from '@/types/database';
import { Building2 } from 'lucide-react';

interface CreateClientDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: ClientFormData) => void;
  isLoading?: boolean;
  initialData?: Client;
  mode?: 'create' | 'edit';
}

const sizeOptions: { value: ClientSize; label: string }[] = [
  { value: 'startup', label: 'Startup (< 50 employees)' },
  { value: 'pme', label: 'SME (50-250 employees)' },
  { value: 'eti', label: 'Mid-sized company (250-5000 employees)' },
  { value: 'grande_entreprise', label: 'Large enterprise (> 5000 employees)' },
];

const industryOptions = [
  'Information Technology',
  'Finance / Banking',
  'Healthcare',
  'Industry',
  'Retail / Distribution',
  'Transportation / Logistics',
  'Energy',
  'Telecommunications',
  'Professional Services',
  'Public Sector',
  'Other',
];

export function CreateClientDialog({ open, onOpenChange, onSubmit, isLoading, initialData, mode = 'create' }: CreateClientDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<ClientFormData>({
    defaultValues: {
      country: 'France',
    },
  });

  // Initialize form with initial data when editing
  React.useEffect(() => {
    if (mode === 'edit' && initialData && open) {
      setValue('name', initialData.name);
      setValue('industry', initialData.industry || '');
      setValue('size', initialData.size || undefined);
      setValue('country', initialData.country);
      setValue('contact_name', initialData.contact_name || '');
      setValue('contact_email', initialData.contact_email || '');
      setValue('notes', initialData.notes || '');
    } else if (mode === 'create' && open) {
      reset({
        country: 'France',
      });
    }
  }, [mode, initialData, open, setValue, reset]);

  const handleFormSubmit = (data: ClientFormData) => {
    onSubmit(data);
    if (mode === 'create') {
      reset();
    }
  };

  const handleClose = () => {
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            {mode === 'edit' ? 'Edit Client' : 'New Client'}
          </DialogTitle>
          <DialogDescription>
            {mode === 'edit'
              ? 'Edit the client information.'
              : 'Add a new client to your portfolio.'
            }
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Company name *</Label>
            <Input
              id="name"
              {...register('name', { required: 'Name is required' })}
              placeholder="Ex: Acme Corporation"
            />
            {errors.name && (
              <p className="text-sm text-destructive">{errors.name.message}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="industry">Industry</Label>
              <Select onValueChange={(value) => setValue('industry', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select" />
                </SelectTrigger>
                <SelectContent>
                  {industryOptions.map((industry) => (
                    <SelectItem key={industry} value={industry}>
                      {industry}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="size">Size</Label>
              <Select onValueChange={(value) => setValue('size', value as ClientSize)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select" />
                </SelectTrigger>
                <SelectContent>
                  {sizeOptions.map((size) => (
                    <SelectItem key={size.value} value={size.value}>
                      {size.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="country">Country</Label>
            <Input
              id="country"
              {...register('country')}
              defaultValue="France"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="contact_name">Primary contact</Label>
              <Input
                id="contact_name"
                {...register('contact_name')}
                placeholder="Contact name"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="contact_email">Contact email</Label>
              <Input
                id="contact_email"
                type="email"
                {...register('contact_email', {
                  required: mode === 'create' ? 'Contact email is required' : false,
                })}
                placeholder="email@example.com"
              />
              {errors.contact_email && (
                <p className="text-sm text-destructive">{errors.contact_email.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">Notes</Label>
            <Textarea
              id="notes"
              {...register('notes')}
              placeholder="Additional information..."
              rows={3}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading
                ? (mode === 'edit' ? 'Updating...' : 'Creating...')
                : (mode === 'edit' ? 'Update Client' : 'Create Client')
              }
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
