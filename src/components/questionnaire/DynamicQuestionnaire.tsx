import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Progress } from '@/components/ui/progress';
import { QuestionSection, Question } from '@/services/intelligenceAgent';
import { ChevronLeft, ChevronRight, CheckCircle2, AlertCircle } from 'lucide-react';

interface DynamicQuestionnaireProps {
  sections: QuestionSection[];
  onComplete: (responses: Record<string, unknown>) => void;
  onCancel?: () => void;
}

export function DynamicQuestionnaire({ sections, onComplete, onCancel }: DynamicQuestionnaireProps) {
  const [currentSectionIndex, setCurrentSectionIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const currentSection = sections[currentSectionIndex];
  const progress = ((currentSectionIndex + 1) / sections.length) * 100;

  const handleInputChange = (questionId: string, value: unknown) => {
    setResponses(prev => ({ ...prev, [questionId]: value }));
    // Clear error when user starts typing
    if (errors[questionId]) {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[questionId];
        return newErrors;
      });
    }
  };

  const validateSection = (): boolean => {
    const newErrors: Record<string, string> = {};
    
    for (const question of currentSection.questions) {
      if (question.required && !responses[question.id]) {
        newErrors[question.id] = 'Ce champ est requis';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (!validateSection()) return;

    if (currentSectionIndex < sections.length - 1) {
      setCurrentSectionIndex(prev => prev + 1);
    } else {
      onComplete(responses);
    }
  };

  const handlePrevious = () => {
    if (currentSectionIndex > 0) {
      setCurrentSectionIndex(prev => prev - 1);
    }
  };

  const renderQuestion = (question: Question) => {
    const error = errors[question.id];

    switch (question.type) {
      case 'text':
      case 'number':
        return (
          <div className="space-y-2">
            <Label htmlFor={question.id}>
              {question.label}
              {question.required && <span className="text-destructive ml-1">*</span>}
            </Label>
            <Input
              id={question.id}
              type={question.type}
              value={(responses[question.id] as string) || ''}
              onChange={(e) => handleInputChange(question.id, e.target.value)}
              className={error ? 'border-destructive' : ''}
            />
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
        );

      case 'textarea':
        return (
          <div className="space-y-2">
            <Label htmlFor={question.id}>
              {question.label}
              {question.required && <span className="text-destructive ml-1">*</span>}
            </Label>
            <Textarea
              id={question.id}
              value={(responses[question.id] as string) || ''}
              onChange={(e) => handleInputChange(question.id, e.target.value)}
              rows={3}
              className={error ? 'border-destructive' : ''}
            />
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
        );

      case 'radio':
      case 'select':
        return (
          <div className="space-y-3">
            <Label>
              {question.label}
              {question.required && <span className="text-destructive ml-1">*</span>}
            </Label>
            <RadioGroup
              value={(responses[question.id] as string) || ''}
              onValueChange={(value) => handleInputChange(question.id, value)}
              className="space-y-2"
            >
              {question.options?.map((option) => (
                <div 
                  key={option}
                  className={`flex items-center space-x-3 p-3 rounded-lg border transition-colors cursor-pointer hover:bg-muted/50 ${
                    responses[question.id] === option ? 'border-primary bg-primary/5' : 'border-muted'
                  }`}
                >
                  <RadioGroupItem value={option} id={`${question.id}-${option}`} />
                  <Label 
                    htmlFor={`${question.id}-${option}`} 
                    className="flex-1 cursor-pointer font-normal"
                  >
                    {option}
                  </Label>
                </div>
              ))}
            </RadioGroup>
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-muted-foreground">
            Section {currentSectionIndex + 1} / {sections.length}
          </span>
          <span className="text-sm font-medium">{Math.round(progress)}%</span>
        </div>
        <Progress value={progress} className="h-2 mb-4" />
        
        <CardTitle>{currentSection.title}</CardTitle>
        <CardDescription>{currentSection.description}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {currentSection.questions.map((question) => (
          <div key={question.id}>
            {renderQuestion(question)}
          </div>
        ))}

        <div className="flex items-center justify-between pt-4 border-t">
          <div>
            {currentSectionIndex > 0 ? (
              <Button variant="outline" onClick={handlePrevious} className="gap-2">
                <ChevronLeft className="h-4 w-4" />
                Précédent
              </Button>
            ) : onCancel ? (
              <Button variant="ghost" onClick={onCancel}>
                Annuler
              </Button>
            ) : null}
          </div>

          <Button onClick={handleNext} className="gap-2">
            {currentSectionIndex < sections.length - 1 ? (
              <>
                Suivant
                <ChevronRight className="h-4 w-4" />
              </>
            ) : (
              <>
                Terminer
                <CheckCircle2 className="h-4 w-4" />
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
