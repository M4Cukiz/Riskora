import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CheckCircle2 } from 'lucide-react';

export function QuestionnaireSubmitted() {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CheckCircle2 className="h-16 w-16 text-green-600 mx-auto mb-4" />
          <CardTitle className="text-green-600">Questionnaire Submitted!</CardTitle>
          <CardDescription>
            Thank you for completing the TPRM questionnaire.
            Your answers have been saved successfully.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-center">
          <p className="text-sm text-muted-foreground mb-4">
            You can safely close this window.
          </p>
          <Button
            onClick={() => window.close()}
            variant="outline"
          >
            Close Window
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export default QuestionnaireSubmitted;