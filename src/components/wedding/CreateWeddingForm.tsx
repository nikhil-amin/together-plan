
'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { CalendarIcon, Loader2 } from 'lucide-react';
import { createWedding } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
// Removed useWedding import as refreshWeddingSession is no longer called directly
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

const formSchema = z.object({
  weddingDate: z.date({
    error: 'Wedding date is required.',
  }),
});

export function CreateWeddingForm() {
  const { user, refreshUser } = useAuth();
  // const { refreshWeddingSession } = useWedding(); // Removed
  const { toast } = useToast();
  const router = useRouter(); // router can be kept if future redirects are needed here
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      weddingDate: new Date(),
    },
  });

  async function onSubmit(values: z.infer<typeof formSchema>) {
    if (!user) {
      toast({ variant: 'destructive', title: 'Error', description: 'You must be logged in to create a wedding.' });
      return;
    }
    setIsSubmitting(true);
    try {
      // The API makes this the person's active plan; loading the profile again shows it,
      // and the app layout then moves on to the dashboard.
      await createWedding(values.weddingDate);
      await refreshUser();
      toast({ title: 'Success!', description: `Wedding session created for ${format(values.weddingDate, "PPP")}.` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to create wedding', description: error.message });
      setIsSubmitting(false); // Only set to false on error, success will navigate away
    }
    // Do not set isSubmitting to false here on success, as navigation should occur.
    // If an error occurs, it's set above. If the component unmounts on success, this state is cleared.
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        <FormField
          control={form.control}
          name="weddingDate"
          render={({ field }) => (
            <FormItem className="flex flex-col items-center">
              <FormLabel className="text-lg font-medium">Select Your Wedding Date</FormLabel>
              <Popover>
                <PopoverTrigger asChild>
                  <FormControl>
                    <Button
                      variant={'outline'}
                      className={cn(
                        'w-[240px] pl-3 text-left font-normal',
                        !field.value && 'text-muted-foreground'
                      )}
                    >
                      {field.value ? (
                        format(field.value, 'PPP')
                      ) : (
                        <span>Pick a date</span>
                      )}
                      <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                    </Button>
                  </FormControl>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={field.value}
                    onSelect={field.onChange}
                    disabled={(date) => date < new Date(new Date().setHours(0,0,0,0)) } // Disable past dates
                    autoFocus
                  />
                </PopoverContent>
              </Popover>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Create Wedding
        </Button>
      </form>
    </Form>
  );
}
