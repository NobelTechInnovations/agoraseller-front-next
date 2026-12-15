'use client';

import Link from 'next/link';
import { useState, useRef, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { checkFile, uploadFile } from '../../../../utils/uploadImage';
import { checkBackground } from '../../../../utils/whiteBackground';
import axiosInstance from '../../../../utils/axios';
import HtmlDescriptionField, { HTML_DESCRIPTION_MAX } from '../../_components/HtmlDescriptionField';
import productApi from '../../_components/api';
import MainPhoto from '../../_components/MainPhoto';
import S3Image from '../../../../components/S3Image';
import { useAiAvailable, AiWriteButton, keywordsText, keywordsList } from '../../_components/aiWrite';
import { apiError } from '../../../../utils/apiError';
import { getSession } from 'next-auth/react';

const AddProduct = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryPath, setCategoryPath] = useState(['All categories']);
  const [categoryPathIds, setCategoryPathIds] = useState([]);
  const [uploadedImages, setUploadedImages] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [mainBusy, setMainBusy] = useState(false);
  const [mainError, setMainError] = useState('');
  const [uploadError, setUploadError] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [htmlDescription, setHtmlDescription] = useState('');
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [keywords, setKeywords] = useState('');
  const aiAvailable = useAiAvailable();
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState(null); // { tone, text }
  const [aiUndo, setAiUndo] = useState(null); // what the seller had before "Write with AI"
  const [aiAttrs, setAiAttrs] = useState(null); // { categoryId, attributes } carried to the next step
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingCategories, setIsLoadingCategories] = useState(false);
  const [currentCategories, setCurrentCategories] = useState([]);
  const fileInputRef = useRef(null);
  const router = useRouter();
  const params = useParams();
  const sellerId = params.sellerid;
  const MAX_IMAGES = 7;

  // Fetch master categories
  const fetchMasterCategories = async () => {
    setIsLoadingCategories(true);
    try {
      const session = await getSession();
      const response = await axiosInstance.get('/v1/seller/category',{
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
      });
      if (response.data.success) {
        setCurrentCategories(response.data.data.categories);
      }
    } catch (error) {
      console.error('Error fetching master categories:', error);
      setUploadError('Failed to load categories. Please try again.');
    } finally {
      setIsLoadingCategories(false);
    }
  };

  // Fetch child categories
  const fetchChildCategories = async (parentId) => {
    setIsLoadingCategories(true);
    try {
      const response = await axiosInstance.get(`/v1/seller/category/${parentId}/tree`);
      if (response.data.success) {
        setCurrentCategories(response.data.data.categories);
      }
    } catch (error) {
      console.error('Error fetching child categories:', error);
      setUploadError('Failed to load subcategories. Please try again.');
    } finally {
      setIsLoadingCategories(false);
    }
  };

  // Load initial categories on component mount
  useEffect(() => {
    fetchMasterCategories();
  }, []);

  // Sample child categories - Remove this as we'll use API data
  const childCategories = {};

  const handleNextClick = async (category) => {
    if (category.hasChildren) {
      setCategoryPath([...categoryPath, category.name]);
      setCategoryPathIds([...categoryPathIds, category._id]);
      await fetchChildCategories(category._id);
    } else {
      // This is an end category
      setSelectedCategory(category);
    }
  };

  const handleBackClick = async () => {
    if (categoryPath.length > 1) {
      const newPath = [...categoryPath];
      const newPathIds = [...categoryPathIds];
      newPath.pop();
      newPathIds.pop();
      setCategoryPath(newPath);
      setCategoryPathIds(newPathIds);
      
      // If we're going back to root, fetch master categories
      if (newPath.length === 1) {
        await fetchMasterCategories();
      } else {
        // Fetch the categories of the parent
        const parentId = newPathIds[newPathIds.length - 1];
        await fetchChildCategories(parentId);
      }
    }
  };

  // One photo stored, with a local preview and whether it is on a white background.
  const storePhoto = async (file) => {
    const check = await checkBackground(file);
    const storedUrl = await uploadFile(file, 'products');
    return { url: URL.createObjectURL(file), name: file.name, storedUrl, check };
  };

  // The main photo is the first one. A new one goes first; the one before it stays among the others.
  const handleMainPhoto = async (file) => {
    setMainError('');
    const problem = checkFile(file);
    if (problem) { setMainError(`${file.name}: ${problem}`); return; }
    if (uploadedImages.length >= MAX_IMAGES) {
      setMainError(`You have ${MAX_IMAGES} photos. Remove one below, then add the new main photo.`);
      return;
    }
    setMainBusy(true);
    try {
      const stored = await storePhoto(file);
      setUploadedImages((prev) => [stored, ...prev]);
    } catch (error) {
      setMainError(`${file.name}: ${apiError(error, 'the upload failed, try again')}`);
    } finally {
      setMainBusy(false);
    }
  };
  const makeMain = (index) => setUploadedImages((prev) => [prev[index], ...prev.filter((_, i) => i !== index)]);
  const mainPhoto = uploadedImages[0] || null;
  const whiteOther = mainPhoto?.check?.white === false ? uploadedImages.findIndex((img, i) => i > 0 && img.check?.white) : -1;

  const handleFileUpload = async (event) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setIsUploading(true);
    setUploadError(null);
    
    try {
      // Calculate how many more images we can add
      const remainingSlots = MAX_IMAGES - uploadedImages.length;
      
      // Take only as many files as we have slots for
      const filesToUpload = Array.from(files).slice(0, remainingSlots);
      
      // Check if we're rejecting any files due to the limit
      if (files.length > remainingSlots) {
        const rejectedCount = files.length - remainingSlots;
        setUploadError(`Only the first ${remainingSlots} image${remainingSlots !== 1 ? 's' : ''} ${remainingSlots !== 1 ? 'were' : 'was'} added. ${rejectedCount} image${rejectedCount !== 1 ? 's' : ''} ${rejectedCount !== 1 ? 'were' : 'was'} rejected due to the ${MAX_IMAGES} image limit.`);
      }
      
      // Each photo goes through the seller API (it checks and stores the file); keep a local preview
      const uploadPromises = filesToUpload.map(async (file) => {
        const problem = checkFile(file);
        if (problem) throw new Error(`${file.name}: ${problem}`);
        try {
          return await storePhoto(file);
        } catch (error) {
          console.error('Error uploading photo:', error);
          throw new Error(`Failed to upload ${file.name}: ${apiError(error, 'please try again')}`);
        }
      });

      const uploadedResults = await Promise.all(uploadPromises);
      setUploadedImages(prev => [...prev, ...uploadedResults]);
      setMainError('');
    } catch (error) {
      console.error('Error handling files:', error);
      setUploadError(error.message || 'Failed to process selected images');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const handleDrop = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    
    const files = event.dataTransfer.files;
    if (files && files.length > 0) {
      const remainingSlots = MAX_IMAGES - uploadedImages.length;
      
      // If we have no slots left, show error and don't process
      if (remainingSlots <= 0) {
        setUploadError(`Maximum of ${MAX_IMAGES} images already reached. No more images can be added.`);
        return;
      }
      
      // Take only as many files as we have slots for
      const filesToUpload = Array.from(files).slice(0, remainingSlots);
      
      // Create a new DataTransfer object with only the files we're keeping
      const dataTransfer = new DataTransfer();
      filesToUpload.forEach(file => dataTransfer.items.add(file));
      
      // Update the file input with the limited files
      fileInputRef.current.files = dataTransfer.files;
      
      // Check if we're rejecting any files due to the limit
      if (files.length > remainingSlots) {
        const rejectedCount = files.length - remainingSlots;
        setUploadError(`Only ${remainingSlots} image${remainingSlots !== 1 ? 's' : ''} ${remainingSlots !== 1 ? 'were' : 'was'} added. ${rejectedCount} image${rejectedCount !== 1 ? 's' : ''} ${rejectedCount !== 1 ? 'were' : 'was'} rejected due to the ${MAX_IMAGES} image limit.`);
      }
      
      // Process the remaining files
      await handleFileUpload({ target: { files: dataTransfer.files } });
    }
  };
  
  const handleRemoveImage = (index) => {
    setUploadedImages(prev => {
      // Revoke object URL to avoid memory leaks
      URL.revokeObjectURL(prev[index].url);
      return prev.filter((_, i) => i !== index);
    });
  };

  // Add a function to dismiss error
  const dismissError = () => {
    setUploadError(null);
  };

  // "Fill with AI": the category from the photos and name (unless the seller chose one),
  // then the title, description and search text. The details step fills the product details.
  const [aiStep, setAiStep] = useState(null); // 'category' | 'writing'
  const [aiChoices, setAiChoices] = useState([]); // categories the AI thought fit, best first

  // Opens the category list at the category's parent, with the category selected.
  const showCategory = async (cat) => {
    const parents = cat.path.slice(0, -1);
    setCategoryPath(['All categories', ...parents.map((p) => p.name)]);
    setCategoryPathIds(parents.map((p) => p.id));
    setSelectedCategory({ _id: cat.id, name: cat.name, hasChildren: false });
    if (parents.length) await fetchChildCategories(parents[parents.length - 1].id);
    else await fetchMasterCategories();
  };

  const fillWithAi = async () => {
    setAiNote(null);
    const images = uploadedImages.map((img) => img.storedUrl).filter(Boolean);
    if (!title.trim() && !description.trim() && !images.length) {
      setAiNote({ tone: 'error', text: 'Add a photo or type the product name first.' });
      return;
    }
    setAiBusy(true);
    const before = { title, description, metaTitle, metaDescription, keywords, picked: false };
    let categoryId = selectedCategory?._id || null;
    let categoryNote = '';
    try {
      if (!categoryId) {
        setAiStep('category');
        try {
          const found = await productApi.aiCategory({ title, description, images });
          setAiChoices([found.category, ...(found.others || [])].filter(Boolean));
          if (found.category) {
            categoryId = found.category.id;
            before.picked = true;
            await showCategory(found.category);
            categoryNote = ` Category: ${found.category.path.map((c) => c.name).join(' › ')}.`;
          } else {
            categoryNote = ' No category fitted, so choose it below.';
          }
        } catch (err) {
          categoryNote = ` ${apiError(err, 'The AI couldn’t choose a category, so choose it below.')}`;
        }
      }
      setAiStep('writing');
      const s = await productApi.aiWrite({ title, description, html_description: htmlDescription, category_id: categoryId, images });
      setAiUndo(before);
      if (s.title) setTitle(s.title);
      if (s.description) setDescription(s.description);
      if (s.meta_title) setMetaTitle(s.meta_title);
      if (s.meta_description) setMetaDescription(s.meta_description);
      if (s.keywords?.length) setKeywords(keywordsText(s.keywords));
      setAiAttrs({ categoryId, attributes: s.attributes || [] });
      setAiNote({ tone: 'ok', text: `AI ${s.photos_used ? 'looked at your photo and ' : ''}wrote the title, description and search text.${categoryNote} Check everything, then continue: the next step fills the product details.` });
    } catch (err) {
      setAiNote({ tone: 'error', text: `${apiError(err, 'The AI couldn’t write that just now. Try again in a moment.')}${categoryNote}` });
    } finally {
      setAiBusy(false);
      setAiStep(null);
    }
  };
  const undoAi = () => {
    if (!aiUndo) return;
    setTitle(aiUndo.title);
    setDescription(aiUndo.description);
    setMetaTitle(aiUndo.metaTitle);
    setMetaDescription(aiUndo.metaDescription);
    setKeywords(aiUndo.keywords);
    if (aiUndo.picked) {
      setSelectedCategory(null);
      setCategoryPath(['All categories']);
      setCategoryPathIds([]);
      setAiChoices([]);
      fetchMasterCategories();
    }
    setAiUndo(null);
    setAiAttrs(null);
    setAiNote(null);
  };
  const otherChoices = aiChoices.filter((c) => c.id !== selectedCategory?._id);

  const handleSaveAndNext = async () => {
    if (!selectedCategory) {
      setUploadError('Please select a category');
      return;
    }

    if (!title.trim()) {
      setUploadError('Please enter a product title');
      return;
    }

    if (uploadedImages.length === 0) {
      setMainError('Add the main photo first');
      setUploadError('Add the main photo first');
      return;
    }

    if (htmlDescription.length > HTML_DESCRIPTION_MAX) {
      setUploadError('Keep the HTML description under 60,000 characters');
      return;
    }

    setIsSubmitting(true);
    setUploadError(null);

    try {
      const payload = {
        product: {
          category_id: selectedCategory._id
        },
        images: uploadedImages.map(img => img.storedUrl),
        title: {
          title: title.trim(),
          description: description.trim(),
          html_description: htmlDescription.trim(),
          meta_title: metaTitle.trim(),
          meta_description: metaDescription.trim(),
          meta_details: keywordsList(keywords)
        }
      };

      const response = await axiosInstance.post('/v1/seller/product', payload);
      
      if (response.data.success) {
        // The seller used AI here: the details step fills the product details with AI as well.
        if (aiAttrs) {
          try {
            const sameCategory = aiAttrs.categoryId && String(aiAttrs.categoryId) === String(selectedCategory._id);
            sessionStorage.setItem(`oykloom-ai:${response.data.data.product.product_id}`, JSON.stringify({ attributes: sameCategory ? aiAttrs.attributes : null }));
          } catch { /* private mode: the seller can still press the button on the next step */ }
        }
        // Navigate to next screen with seller ID and product ID
        router.push(`/store-manage/inventory/${sellerId}/add/${response.data.data.product.product_id}`);
      } else {
        throw new Error(response.data.message || 'Failed to create product');
      }
    } catch (error) {
      console.error('Error creating product:', error);
      setUploadError(error.response?.data?.message || error.message || 'Failed to create product');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Welcome Section */}
      <div className="mb-8">
        <h3 className="text-2xl font-semibold text-gray-800 mb-4">Create New Listing</h3>

        <div className="bg-blue-100 p-4 mb-4 rounded-sm">
          <p className="text-sm text-gray-600">
            <b>Note:</b> you must specify all product data such as title, description, and keywords in the respective national language of desired region.
          </p>
        </div>

        <div className="flex gap-6">
          {/* Product Form - 2/3 width */}
          <div className="w-2/3">
            <div className="bg-white p-6 rounded-sm border border-gray-200">
              <form>
                <div className="grid grid-cols-2 gap-6">
                  {aiAvailable && (
                    <div className="col-span-2 border border-gray-300 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm text-gray-700">
                          Add a photo and type the product name. AI chooses the category, writes the title, description and search text, and fills the product details on the next step. You can change everything.
                        </p>
                        <AiWriteButton
                          onClick={fillWithAi}
                          busy={aiBusy}
                          disabled={isSubmitting || isUploading}
                          label="Fill with AI"
                          busyLabel={aiStep === 'category' ? 'Finding the category…' : 'Writing…'}
                          title="Chooses the category and writes the listing from your photo and product name. You can change anything before saving."
                        />
                      </div>
                      {aiNote && (
                        <p role={aiNote.tone === 'error' ? 'alert' : 'status'} className={`mt-3 text-sm ${aiNote.tone === 'error' ? 'text-red-600' : 'text-green-700'}`}>
                          {aiNote.text}
                          {aiNote.tone === 'ok' && aiUndo && <> <button type="button" className="font-medium underline" onClick={undoAi}>Undo</button></>}
                        </p>
                      )}
                      {otherChoices.length > 0 && !aiBusy && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                          <span className="text-gray-600">Other categories that could fit:</span>
                          {otherChoices.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => showCategory(c)}
                              disabled={isLoadingCategories}
                              className="border border-gray-300 bg-white !px-2 !py-0.5 text-xs text-gray-800 hover:bg-gray-50 disabled:opacity-60"
                            >
                              {c.path.map((p) => p.name).join(' › ')}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="col-span-2 bg-gray-100 p-4">
                    <p className="text-sm text-gray-600">
                      The product title should summarize the most important product details in short, concise and informative manner. Customer should be able to 
                      identify the type of product and its main features at a glance. The ideal length is <b>50-80 characters</b>, this will ensure the entire title is visible in search results.
                    </p>
                  </div>
                  <div className="col-span-2">
                    <label htmlFor="title" className="block font-bold text-sm text-gray-700 mb-1">
                      Product Title
                    </label>
                    <textarea
                      id="title"
                      rows={2}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="mt-1 p-1 block w-full border border-gray-300 focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                    />
                  </div>

                  <div className="col-span-2 bg-gray-100 p-4">
                    <p className="text-sm text-gray-600">
                      Create a detailed description that highlights the product&apos;s features, benefits, and unique selling points.
                      Briefly and concisely describe the function, the structure and any other relevant information. Always put the most important 
                      information at the beginning of the description.
                    </p>
                  </div>

                  <div className="col-span-2">
                    <label htmlFor="description" className="block font-bold text-sm text-gray-700 mb-1">
                      Product Description
                    </label>
                    <textarea
                      id="description"
                      rows={5}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="mt-1 p-1 block w-full border border-gray-300 focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                    />
                  </div>

                  <div className="col-span-2">
                    <HtmlDescriptionField
                      value={htmlDescription}
                      onChange={setHtmlDescription}
                      className="mt-1 p-2 block w-full border border-gray-300 focus:border-indigo-500 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="col-span-2 bg-gray-100 p-4">
                    <p className="text-sm text-gray-600">
                      <b>Search and SEO (optional).</b> How this product shows in search results. Left blank, the title and description are used.
                    </p>
                  </div>
                  <div className="col-span-2">
                    <label htmlFor="meta-title" className="block font-bold text-sm text-gray-700 mb-1">Search title</label>
                    <input id="meta-title" value={metaTitle} maxLength={70} onChange={(e) => setMetaTitle(e.target.value)}
                      placeholder={title || 'Shown as the page title in search results'}
                      className="mt-1 p-1 block w-full border border-gray-300 focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm" />
                    <p className="mt-1 text-xs text-gray-500">{metaTitle.trim().length}/60 characters recommended.</p>
                  </div>
                  <div className="col-span-2">
                    <label htmlFor="meta-description" className="block font-bold text-sm text-gray-700 mb-1">Search description</label>
                    <textarea id="meta-description" rows={2} value={metaDescription} maxLength={160} onChange={(e) => setMetaDescription(e.target.value)}
                      placeholder="One sentence about the product, shown under the title in search results"
                      className="mt-1 p-1 block w-full border border-gray-300 focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm" />
                    <p className="mt-1 text-xs text-gray-500">{metaDescription.trim().length}/155 characters recommended.</p>
                  </div>
                  <div className="col-span-2">
                    <label htmlFor="keywords" className="block font-bold text-sm text-gray-700 mb-1">Search keywords</label>
                    <input id="keywords" value={keywords} onChange={(e) => setKeywords(e.target.value)}
                      placeholder="e.g. cotton t-shirt, block print, summer wear"
                      className="mt-1 p-1 block w-full border border-gray-300 focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm" />
                    <p className="mt-1 text-xs text-gray-500">Separate with commas. Buyers who search for these words find this product.</p>
                  </div>

                  {/* Category Selection */}
                  <div className="col-span-2">
                    <div className="mb-6">
                      <div className="mb-4">
                        {/* Category Path */}
                        <div className="flex items-center gap-2 text-sm text-gray-600 mb-4">
                          {categoryPath.map((category, index) => (
                            <div key={index} className="flex items-center">
                              <span className={index === categoryPath.length - 1 ? "font-medium" : ""}>{category}</span>
                              {index < categoryPath.length - 1 && <span className="mx-2">›</span>}
                            </div>
                          ))}
                        </div>

                        {/* Category Table */}
                        <div>
                          <label className="block text-sm text-gray-700 mb-2">Choose your desired category:</label>
                          <div className="border border-gray-200 rounded-md">
                            <div className="py-2 px-4 bg-gray-50 border-b border-gray-200 flex justify-between items-center">
                              <span className="text-sm font-medium text-gray-800">
                                {categoryPath[categoryPath.length - 1]}
                              </span>
                              {categoryPath.length > 1 && (
                                <button
                                  type="button"
                                  onClick={handleBackClick}
                                  className="text-sm text-blue-600 hover:text-blue-800"
                                  disabled={isLoadingCategories}
                                >
                                  Back
                                </button>
                              )}
                            </div>
                            <div className="divide-y divide-gray-200">
                              {isLoadingCategories ? (
                                <div className="py-8 flex justify-center items-center">
                                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
                                </div>
                              ) : currentCategories.length === 0 ? (
                                <div className="py-8 text-center text-gray-500">
                                  No categories found
                                </div>
                              ) : (
                                currentCategories.map((category, index) => (
                                  <div 
                                    key={category._id}
                                    className={`flex items-center justify-between py-3 px-4 hover:bg-gray-50 ${selectedCategory?._id === category._id ? 'bg-blue-50 border-l-4 border-blue-500' : ''}`}
                                  >
                                    <div className="flex items-center space-x-3">
                                      <span className={`text-sm font-semibold hover:underline ${selectedCategory?._id === category._id ? 'text-blue-700 font-medium' : 'text-gray-700'}`}>
                                        {category.name}
                                      </span>
                                      {selectedCategory?._id === category._id && (
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-blue-500" viewBox="0 0 20 20" fill="currentColor">
                                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                        </svg>
                                      )}
                                    </div>
                                    <button 
                                      type="button"
                                      className={`text-sm hover:underline ${
                                        selectedCategory?._id === category._id 
                                          ? 'text-blue-600 font-medium'
                                          : category.hasChildren 
                                            ? 'text-gray-500 hover:text-blue-600' 
                                            : 'text-blue-600 hover:text-blue-800'
                                      }`}
                                      onClick={() => handleNextClick(category)}
                                      disabled={isLoadingCategories}
                                    >
                                      {category.hasChildren ? 'Next' : selectedCategory?._id === category._id ? 'Selected' : 'Select'}
                                    </button>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </form>
            </div>
          </div>

          {/* Image Upload Section - 1/3 width */}
          <div className="w-1/3">
            <div className="bg-white p-6 rounded-lg border border-gray-300">
              <MainPhoto
                src={mainPhoto?.url}
                check={mainPhoto?.check}
                busy={mainBusy}
                disabled={isSubmitting}
                error={mainError}
                onPick={handleMainPhoto}
                onRemove={() => handleRemoveImage(0)}
                other={whiteOther > 0 ? whiteOther : null}
                onUseOther={makeMain}
              />

              <div className="mt-6 flex justify-between items-center">
                <h4 className="text-sm font-semibold text-gray-800">More photos</h4>
                <div className="text-sm bg-gray-100 px-2 py-1 rounded-md">
                  <span className={uploadedImages.length === MAX_IMAGES ? "font-bold text-indigo-600" : ""}>
                    {uploadedImages.length}/{MAX_IMAGES} photos
                  </span>
                </div>
              </div>
              <p className="mb-3 mt-0.5 text-xs text-gray-500">The back, close-ups, the product in use, in any setting.</p>
              
              <div 
                className={`border-2 border-dashed ${uploadedImages.length >= MAX_IMAGES ? 'border-gray-200 bg-gray-50' : 'border-gray-300'} rounded-lg p-6 text-center`}
                onDragOver={handleDragOver}
                onDrop={uploadedImages.length >= MAX_IMAGES ? null : handleDrop}
              >
                <div className="space-y-1 text-center">
                  <svg
                    className={`mx-auto h-12 w-12 ${uploadedImages.length >= MAX_IMAGES ? 'text-gray-300' : 'text-gray-400'}`}
                    stroke="currentColor"
                    fill="none"
                    viewBox="0 0 48 48"
                    aria-hidden="true"
                  >
                    <path
                      d="M28 8H12a4 4 0 00-4 4v20m32-12v8m0 0v8a4 4 0 01-4 4H12a4 4 0 01-4-4v-4m32-4l-3.172-3.172a4 4 0 00-5.656 0L28 28M8 32l9.172-9.172a4 4 0 015.656 0L28 28m0 0l4 4m4-24h8m-4-4v8m-12 4h.02"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <div className="flex text-sm text-gray-600">
                    <label
                      htmlFor="file-upload"
                      className={`relative ${uploadedImages.length >= MAX_IMAGES ? 'cursor-not-allowed bg-gray-100 text-gray-400' : 'cursor-pointer bg-white text-indigo-600 hover:text-indigo-500'} rounded-md font-medium focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-indigo-500`}
                    >
                      <span>{uploadedImages.length >= MAX_IMAGES ? 'Maximum reached' : 'Upload photos'}</span>
                      <input 
                        id="file-upload" 
                        name="file-upload" 
                        type="file" 
                        className="sr-only" 
                        ref={fileInputRef}
                        onChange={uploadedImages.length >= MAX_IMAGES ? null : handleFileUpload}
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadedImages.length >= MAX_IMAGES}
                      />
                    </label>
                    {uploadedImages.length < MAX_IMAGES && <p className="pl-1">or drag and drop</p>}
                  </div>
                  {uploadedImages.length < MAX_IMAGES ? (
                    <p className="text-xs text-gray-500">JPG, PNG or WebP, up to 5 MB each</p>
                  ) : (
                    <p className="text-xs text-gray-500">You&apos;ve reached the maximum of {MAX_IMAGES} photos</p>
                  )}
                </div>
              </div>

              {/* Error message display */}
              {uploadError && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-md relative">
                  <button 
                    onClick={dismissError}
                    className="absolute top-2 right-2 text-red-400 hover:text-red-600"
                    aria-label="Dismiss error"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                    </svg>
                  </button>
                  <p className="text-sm text-red-600 pr-7">{uploadError}</p>
                </div>
              )}

              {/* Loading indicator */}
              {isUploading && (
                <div className="mt-4 text-center">
                  <div className="inline-flex items-center px-4 py-2">
                    <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-indigo-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span className="text-sm text-gray-600">Processing images...</span>
                  </div>
                </div>
              )}

              {/* The other photos; the first one shows in the main slot above */}
              {uploadedImages.length > 1 && (
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {uploadedImages.slice(1).map((image, n) => {
                    const index = n + 1;
                    return (
                      <div key={image.storedUrl} className="relative aspect-square overflow-hidden rounded-lg border border-gray-200 bg-white">
                        <S3Image src={image.url} alt={image.name} width={120} height={120} className="h-full w-full" />
                        <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/55 px-1 py-0.5">
                          <button type="button" onClick={() => makeMain(index)} title="Use as the main photo"
                            className="!p-0.5 text-[11px] font-medium text-white hover:underline">
                            Main
                          </button>
                          <button type="button" onClick={() => handleRemoveImage(index)} title="Remove this photo" aria-label={`Remove photo ${index + 1}`}
                            className="!p-0.5 text-[11px] font-medium text-white hover:underline">
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add Save and Next button at the bottom */}
      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={handleSaveAndNext}
          disabled={isSubmitting || isUploading || mainBusy}
          className={`inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white 
            ${isSubmitting 
              ? 'bg-indigo-400 cursor-not-allowed' 
              : 'bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500'
            }`}
        >
          {isSubmitting ? (
            <>
              <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              Creating Product...
            </>
          ) : (
            'Save and Next'
          )}
        </button>
      </div>
    </div>
  );
};

export default AddProduct;