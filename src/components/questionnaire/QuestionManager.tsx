import React, { useState, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { questionnaireBank } from '@/data/questionnaire-bank';
import { QuestionnaireQuestion } from '@/types/evaluation';
import {
  Plus,
  Edit,
  Trash2,
  FolderPlus,
  Folder,
  FileText,
  Settings,
  Eye,
  EyeOff
} from 'lucide-react';

interface QuestionManagerProps {
  supplierId: string;
  supplierSector: 'it' | 'non-it';
}

interface CustomQuestion extends QuestionnaireQuestion {
  isCustom: boolean;
  supplierId: string;
}

interface CustomCategory {
  id: string;
  name: string;
  nameFr: string;
  description?: string;
  supplierId: string;
}

export function QuestionManager({ supplierId, supplierSector }: QuestionManagerProps) {
  const { toast } = useToast();

  // State for custom questions and categories
  const [customQuestions, setCustomQuestions] = useState<CustomQuestion[]>([]);
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>([]);

  // Dialog states
  const [showAddQuestionDialog, setShowAddQuestionDialog] = useState(false);
  const [showAddCategoryDialog, setShowAddCategoryDialog] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<CustomQuestion | null>(null);
  const [editingCategory, setEditingCategory] = useState<CustomCategory | null>(null);

  // Form states
  const [questionForm, setQuestionForm] = useState({
    category: '',
    question: '',
    questionFr: '',
    type: 'text' as QuestionnaireQuestion['type'],
    required: false,
    options: [] as { value: string; label: string; labelFr: string }[],
    riskWeight: 2,
    helpText: '',
    helpTextFr: '',
    description: '',
    descriptionFr: '',
  });

  const [categoryForm, setCategoryForm] = useState({
    name: '',
    nameFr: '',
    description: '',
  });

  // Combine static and custom questions
  const allQuestions = useMemo(() => {
    const staticQuestions = questionnaireBank
      .filter(q => q.forSectors.includes(supplierSector))
      .map(q => ({ ...q, isCustom: false, supplierId: '' } as CustomQuestion));

    return [...staticQuestions, ...customQuestions];
  }, [supplierSector, customQuestions]);

  // Group questions by category
  const questionsByCategory = useMemo(() => {
    const grouped: Record<string, CustomQuestion[]> = {};

    allQuestions.forEach(question => {
      if (!grouped[question.category]) {
        grouped[question.category] = [];
      }
      grouped[question.category].push(question);
    });

    return grouped;
  }, [allQuestions]);

  // Get all categories (static + custom)
  const allCategories = useMemo(() => {
    const staticCats = Array.from(new Set(questionnaireBank
      .filter(q => q.forSectors.includes(supplierSector))
      .map(q => q.category)));

    const customCats = customCategories.map(c => c.name);

    return [...staticCats, ...customCats];
  }, [supplierSector, customCategories]);

  // Handle adding new question
  const handleAddQuestion = () => {
    if (!questionForm.category || !questionForm.question || !questionForm.questionFr) {
      toast({
        title: "Erreur",
        description: "Veuillez remplir tous les champs obligatoires.",
        variant: "destructive",
      });
      return;
    }

    const newQuestion: CustomQuestion = {
      id: `custom_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      ...questionForm,
      isCustom: true,
      supplierId,
      forSupplierTypes: ['new', 'referenced', 'existing'],
      forSectors: [supplierSector],
      priority: 'standard',
    };

    setCustomQuestions(prev => [...prev, newQuestion]);
    setQuestionForm({
      category: '',
      question: '',
      questionFr: '',
      type: 'text',
      required: false,
      options: [],
      riskWeight: 2,
      helpText: '',
      helpTextFr: '',
      description: '',
      descriptionFr: '',
    });
    setShowAddQuestionDialog(false);

    toast({
      title: "Question ajoutée",
      description: "La question personnalisée a été ajoutée avec succès.",
    });
  };

  // Handle editing question
  const handleEditQuestion = (question: CustomQuestion) => {
    setEditingQuestion(question);
    setQuestionForm({
      category: question.category,
      question: question.question,
      questionFr: question.questionFr,
      type: question.type,
      required: question.required,
      options: question.options || [],
      riskWeight: question.riskWeight,
      helpText: question.helpText || '',
      helpTextFr: question.helpTextFr || '',
      description: question.description || '',
      descriptionFr: question.descriptionFr || '',
    });
  };

  const handleUpdateQuestion = () => {
    if (!editingQuestion) return;

    const updatedQuestion: CustomQuestion = {
      ...editingQuestion,
      ...questionForm,
    };

    setCustomQuestions(prev =>
      prev.map(q => q.id === editingQuestion.id ? updatedQuestion : q)
    );

    setEditingQuestion(null);
    setQuestionForm({
      category: '',
      question: '',
      questionFr: '',
      type: 'text',
      required: false,
      options: [],
      riskWeight: 2,
      helpText: '',
      helpTextFr: '',
      description: '',
      descriptionFr: '',
    });

    toast({
      title: "Question modifiée",
      description: "La question a été modifiée avec succès.",
    });
  };

  // Handle deleting question
  const handleDeleteQuestion = (questionId: string) => {
    setCustomQuestions(prev => prev.filter(q => q.id !== questionId));
    toast({
      title: "Question supprimée",
      description: "La question a été supprimée avec succès.",
    });
  };

  // Handle adding new category
  const handleAddCategory = () => {
    if (!categoryForm.name || !categoryForm.nameFr) {
      toast({
        title: "Erreur",
        description: "Veuillez remplir tous les champs obligatoires.",
        variant: "destructive",
      });
      return;
    }

    const newCategory: CustomCategory = {
      id: `cat_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      ...categoryForm,
      supplierId,
    };

    setCustomCategories(prev => [...prev, newCategory]);
    setCategoryForm({
      name: '',
      nameFr: '',
      description: '',
    });
    setShowAddCategoryDialog(false);

    toast({
      title: "Catégorie ajoutée",
      description: "La catégorie personnalisée a été ajoutée avec succès.",
    });
  };

  // Handle editing category
  const handleEditCategory = (category: CustomCategory) => {
    setEditingCategory(category);
    setCategoryForm({
      name: category.name,
      nameFr: category.nameFr,
      description: category.description || '',
    });
  };

  const handleUpdateCategory = () => {
    if (!editingCategory) return;

    const updatedCategory: CustomCategory = {
      ...editingCategory,
      ...categoryForm,
    };

    setCustomCategories(prev =>
      prev.map(c => c.id === editingCategory.id ? updatedCategory : c)
    );

    setEditingCategory(null);
    setCategoryForm({
      name: '',
      nameFr: '',
      description: '',
    });

    toast({
      title: "Catégorie modifiée",
      description: "La catégorie a été modifiée avec succès.",
    });
  };

  // Handle deleting category
  const handleDeleteCategory = (categoryId: string) => {
    const category = customCategories.find(c => c.id === categoryId);
    if (!category) return;

    // Check if category has questions
    const hasQuestions = customQuestions.some(q => q.category === category.name);
    if (hasQuestions) {
      toast({
        title: "Erreur",
        description: "Impossible de supprimer une catégorie contenant des questions.",
        variant: "destructive",
      });
      return;
    }

    setCustomCategories(prev => prev.filter(c => c.id !== categoryId));
    toast({
      title: "Catégorie supprimée",
      description: "La catégorie a été supprimée avec succès.",
    });
  };

  // Add option to question form
  const addOption = () => {
    setQuestionForm(prev => ({
      ...prev,
      options: [...prev.options, { value: '', label: '', labelFr: '' }]
    }));
  };

  // Update option
  const updateOption = (index: number, field: string, value: string) => {
    setQuestionForm(prev => ({
      ...prev,
      options: prev.options.map((opt, i) =>
        i === index ? { ...opt, [field]: value } : opt
      )
    }));
  };

  // Remove option
  const removeOption = (index: number) => {
    setQuestionForm(prev => ({
      ...prev,
      options: prev.options.filter((_, i) => i !== index)
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header with actions */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold">Gestion des questions</h3>
          <p className="text-sm text-muted-foreground">
            Gérez les questions du questionnaire pour ce fournisseur
          </p>
        </div>
        <div className="flex gap-2">
          <Dialog open={showAddCategoryDialog} onOpenChange={setShowAddCategoryDialog}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <FolderPlus className="h-4 w-4 mr-2" />
                Nouvelle catégorie
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Ajouter une catégorie</DialogTitle>
                <DialogDescription>
                  Créez une nouvelle catégorie pour organiser vos questions.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="cat-name">Nom (EN)</Label>
                  <Input
                    id="cat-name"
                    value={categoryForm.name}
                    onChange={(e) => setCategoryForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="Category name"
                  />
                </div>
                <div>
                  <Label htmlFor="cat-name-fr">Nom (FR)</Label>
                  <Input
                    id="cat-name-fr"
                    value={categoryForm.nameFr}
                    onChange={(e) => setCategoryForm(prev => ({ ...prev, nameFr: e.target.value }))}
                    placeholder="Nom de la catégorie"
                  />
                </div>
                <div>
                  <Label htmlFor="cat-desc">Description (optionnel)</Label>
                  <Textarea
                    id="cat-desc"
                    value={categoryForm.description}
                    onChange={(e) => setCategoryForm(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="Description de la catégorie"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowAddCategoryDialog(false)}>
                  Annuler
                </Button>
                <Button onClick={handleAddCategory}>
                  Ajouter
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={showAddQuestionDialog} onOpenChange={setShowAddQuestionDialog}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="h-4 w-4 mr-2" />
                Nouvelle question
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Ajouter une question</DialogTitle>
                <DialogDescription>
                  Créez une nouvelle question personnalisée pour ce fournisseur.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="q-category">Catégorie</Label>
                    <Select
                      value={questionForm.category}
                      onValueChange={(value) => setQuestionForm(prev => ({ ...prev, category: value }))}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Sélectionner une catégorie" />
                      </SelectTrigger>
                      <SelectContent>
                        {allCategories.map(category => (
                          <SelectItem key={category} value={category}>
                            {category}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="q-type">Type</Label>
                    <Select
                      value={questionForm.type}
                      onValueChange={(value: QuestionnaireQuestion['type']) =>
                        setQuestionForm(prev => ({ ...prev, type: value }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="text">Texte</SelectItem>
                        <SelectItem value="textarea">Zone de texte</SelectItem>
                        <SelectItem value="select">Sélection</SelectItem>
                        <SelectItem value="multi-select">Sélection multiple</SelectItem>
                        <SelectItem value="boolean">Oui/Non</SelectItem>
                        <SelectItem value="number">Nombre</SelectItem>
                        <SelectItem value="date">Date</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div>
                  <Label htmlFor="q-text">Question (EN) *</Label>
                  <Textarea
                    id="q-text"
                    value={questionForm.question}
                    onChange={(e) => setQuestionForm(prev => ({ ...prev, question: e.target.value }))}
                    placeholder="Enter the question in English"
                  />
                </div>

                <div>
                  <Label htmlFor="q-text-fr">Question (FR) *</Label>
                  <Textarea
                    id="q-text-fr"
                    value={questionForm.questionFr}
                    onChange={(e) => setQuestionForm(prev => ({ ...prev, questionFr: e.target.value }))}
                    placeholder="Entrez la question en français"
                  />
                </div>

                {(questionForm.type === 'select' || questionForm.type === 'multi-select') && (
                  <div>
                    <Label>Options</Label>
                    <div className="space-y-2">
                      {questionForm.options.map((option, index) => (
                        <div key={index} className="flex gap-2 items-center">
                          <Input
                            placeholder="Value"
                            value={option.value}
                            onChange={(e) => updateOption(index, 'value', e.target.value)}
                          />
                          <Input
                            placeholder="Label (EN)"
                            value={option.label}
                            onChange={(e) => updateOption(index, 'label', e.target.value)}
                          />
                          <Input
                            placeholder="Label (FR)"
                            value={option.labelFr}
                            onChange={(e) => updateOption(index, 'labelFr', e.target.value)}
                          />
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => removeOption(index)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                      <Button variant="outline" size="sm" onClick={addOption}>
                        <Plus className="h-4 w-4 mr-2" />
                        Ajouter une option
                      </Button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="q-weight">Poids du risque (1-5)</Label>
                    <Input
                      id="q-weight"
                      type="number"
                      min="1"
                      max="5"
                      value={questionForm.riskWeight}
                      onChange={(e) => setQuestionForm(prev => ({
                        ...prev,
                        riskWeight: parseInt(e.target.value) || 2
                      }))}
                    />
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="q-required"
                      checked={questionForm.required}
                      onCheckedChange={(checked) =>
                        setQuestionForm(prev => ({ ...prev, required: checked as boolean }))}
                    />
                    <Label htmlFor="q-required">Obligatoire</Label>
                  </div>
                </div>

                <div>
                  <Label htmlFor="q-help">Texte d'aide (EN)</Label>
                  <Textarea
                    id="q-help"
                    value={questionForm.helpText}
                    onChange={(e) => setQuestionForm(prev => ({ ...prev, helpText: e.target.value }))}
                    placeholder="Help text in English"
                  />
                </div>

                <div>
                  <Label htmlFor="q-help-fr">Texte d'aide (FR)</Label>
                  <Textarea
                    id="q-help-fr"
                    value={questionForm.helpTextFr}
                    onChange={(e) => setQuestionForm(prev => ({ ...prev, helpTextFr: e.target.value }))}
                    placeholder="Texte d'aide en français"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowAddQuestionDialog(false)}>
                  Annuler
                </Button>
                <Button onClick={handleAddQuestion}>
                  Ajouter
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Questions list grouped by category */}
      <Accordion type="multiple" className="space-y-4">
        {Object.entries(questionsByCategory).map(([category, questions]) => (
          <AccordionItem key={category} value={category}>
            <AccordionTrigger className="hover:no-underline">
              <div className="flex items-center gap-3">
                <Folder className="h-5 w-5 text-blue-500" />
                <div className="text-left">
                  <div className="font-medium">{category}</div>
                  <div className="text-sm text-muted-foreground">
                    {questions.length} question{questions.length > 1 ? 's' : ''}
                  </div>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <div className="space-y-3 pt-2">
                {questions.map((question) => (
                  <Card key={question.id} className="border-l-4 border-l-blue-500">
                    <CardContent className="pt-4">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <FileText className="h-4 w-4 text-muted-foreground" />
                            <Badge variant={question.isCustom ? "default" : "secondary"}>
                              {question.isCustom ? "Personnalisée" : "Standard"}
                            </Badge>
                            <Badge variant="outline">{question.type}</Badge>
                            {question.required && <Badge variant="destructive">Obligatoire</Badge>}
                          </div>
                          <h4 className="font-medium mb-1">{question.questionFr}</h4>
                          <p className="text-sm text-muted-foreground mb-2">{question.question}</p>
                          {question.descriptionFr && (
                            <p className="text-sm text-blue-600 mb-2">{question.descriptionFr}</p>
                          )}
                          {question.options && question.options.length > 0 && (
                            <div className="text-sm">
                              <span className="font-medium">Options: </span>
                              {question.options.map(opt => opt.labelFr).join(', ')}
                            </div>
                          )}
                        </div>
                        <div className="flex gap-1">
                          {question.isCustom && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleEditQuestion(question)}
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button variant="ghost" size="sm">
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Supprimer la question</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      Êtes-vous sûr de vouloir supprimer cette question ? Cette action est irréversible.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Annuler</AlertDialogCancel>
                                    <AlertDialogAction
                                      onClick={() => handleDeleteQuestion(question.id)}
                                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                    >
                                      Supprimer
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            </>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>

      {/* Edit Question Dialog */}
      {editingQuestion && (
        <Dialog open={!!editingQuestion} onOpenChange={() => setEditingQuestion(null)}>
          <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Modifier la question</DialogTitle>
              <DialogDescription>
                Modifiez les détails de cette question personnalisée.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              {/* Same form fields as add dialog */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="edit-q-category">Catégorie</Label>
                  <Select
                    value={questionForm.category}
                    onValueChange={(value) => setQuestionForm(prev => ({ ...prev, category: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Sélectionner une catégorie" />
                    </SelectTrigger>
                    <SelectContent>
                      {allCategories.map(category => (
                        <SelectItem key={category} value={category}>
                          {category}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="edit-q-type">Type</Label>
                  <Select
                    value={questionForm.type}
                    onValueChange={(value: QuestionnaireQuestion['type']) =>
                      setQuestionForm(prev => ({ ...prev, type: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="text">Texte</SelectItem>
                      <SelectItem value="textarea">Zone de texte</SelectItem>
                      <SelectItem value="select">Sélection</SelectItem>
                      <SelectItem value="multi-select">Sélection multiple</SelectItem>
                      <SelectItem value="boolean">Oui/Non</SelectItem>
                      <SelectItem value="number">Nombre</SelectItem>
                      <SelectItem value="date">Date</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor="edit-q-text">Question (EN) *</Label>
                <Textarea
                  id="edit-q-text"
                  value={questionForm.question}
                  onChange={(e) => setQuestionForm(prev => ({ ...prev, question: e.target.value }))}
                  placeholder="Enter the question in English"
                />
              </div>

              <div>
                <Label htmlFor="edit-q-text-fr">Question (FR) *</Label>
                <Textarea
                  id="edit-q-text-fr"
                  value={questionForm.questionFr}
                  onChange={(e) => setQuestionForm(prev => ({ ...prev, questionFr: e.target.value }))}
                  placeholder="Entrez la question en français"
                />
              </div>

              {(questionForm.type === 'select' || questionForm.type === 'multi-select') && (
                <div>
                  <Label>Options</Label>
                  <div className="space-y-2">
                    {questionForm.options.map((option, index) => (
                      <div key={index} className="flex gap-2 items-center">
                        <Input
                          placeholder="Value"
                          value={option.value}
                          onChange={(e) => updateOption(index, 'value', e.target.value)}
                        />
                        <Input
                          placeholder="Label (EN)"
                          value={option.label}
                          onChange={(e) => updateOption(index, 'label', e.target.value)}
                        />
                        <Input
                          placeholder="Label (FR)"
                          value={option.labelFr}
                          onChange={(e) => updateOption(index, 'labelFr', e.target.value)}
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => removeOption(index)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                    <Button variant="outline" size="sm" onClick={addOption}>
                      <Plus className="h-4 w-4 mr-2" />
                      Ajouter une option
                    </Button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="edit-q-weight">Poids du risque (1-5)</Label>
                  <Input
                    id="edit-q-weight"
                    type="number"
                    min="1"
                    max="5"
                    value={questionForm.riskWeight}
                    onChange={(e) => setQuestionForm(prev => ({
                      ...prev,
                      riskWeight: parseInt(e.target.value) || 2
                    }))}
                  />
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="edit-q-required"
                    checked={questionForm.required}
                    onCheckedChange={(checked) =>
                      setQuestionForm(prev => ({ ...prev, required: checked as boolean }))}
                  />
                  <Label htmlFor="edit-q-required">Obligatoire</Label>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditingQuestion(null)}>
                Annuler
              </Button>
              <Button onClick={handleUpdateQuestion}>
                Modifier
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Edit Category Dialog */}
      {editingCategory && (
        <Dialog open={!!editingCategory} onOpenChange={() => setEditingCategory(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Modifier la catégorie</DialogTitle>
              <DialogDescription>
                Modifiez les détails de cette catégorie personnalisée.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="edit-cat-name">Nom (EN)</Label>
                <Input
                  id="edit-cat-name"
                  value={categoryForm.name}
                  onChange={(e) => setCategoryForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Category name"
                />
              </div>
              <div>
                <Label htmlFor="edit-cat-name-fr">Nom (FR)</Label>
                <Input
                  id="edit-cat-name-fr"
                  value={categoryForm.nameFr}
                  onChange={(e) => setCategoryForm(prev => ({ ...prev, nameFr: e.target.value }))}
                  placeholder="Nom de la catégorie"
                />
              </div>
              <div>
                <Label htmlFor="edit-cat-desc">Description (optionnel)</Label>
                <Textarea
                  id="edit-cat-desc"
                  value={categoryForm.description}
                  onChange={(e) => setCategoryForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Description de la catégorie"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditingCategory(null)}>
                Annuler
              </Button>
              <Button onClick={handleUpdateCategory}>
                Modifier
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Categories Management */}
      {customCategories.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Catégories personnalisées</CardTitle>
            <CardDescription>
              Gérez vos catégories personnalisées
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {customCategories.map((category) => (
                <div key={category.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div>
                    <div className="font-medium">{category.nameFr}</div>
                    <div className="text-sm text-muted-foreground">{category.name}</div>
                    {category.description && (
                      <div className="text-sm text-blue-600 mt-1">{category.description}</div>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleEditCategory(category)}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="sm">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Supprimer la catégorie</AlertDialogTitle>
                          <AlertDialogDescription>
                            Êtes-vous sûr de vouloir supprimer cette catégorie ? Toutes les questions associées devront être supprimées ou réassignées.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Annuler</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleDeleteCategory(category.id)}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            Supprimer
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}